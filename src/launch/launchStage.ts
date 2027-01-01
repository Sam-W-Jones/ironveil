import { Vector3 } from 'three';
import { FOV, type Studio } from '../bay/studio';
import type { Tuning } from '../config/tuning';
import type { Smear } from '../models/glow';
import type { MechChoice } from '../models/mech';
import { dull } from '../models/skinShader';
import { smooth, span } from './curve';
import type { Plan } from './draw';
import { FAR, isInside, LaunchScene } from './launchScene';
import { levelled } from './levels';
import { shakeAt } from './shake';
import { viewOf } from './shots';
import { flowAt } from './tempo';
import { shotAt, stillAt, type Cues, type ShotName, type StillName } from './timeline';
import type { View } from './view';

/** Where the launch is, for one frame. */
export interface Moment {
  /** Milliseconds since the picture came up. */
  readonly ms: number;
  /** Seconds since the last frame. */
  readonly dt: number;
  /** Whether nothing should move by itself. */
  readonly still: boolean;
}

const RAD = Math.PI / 180;
/** The camera's near plane, which some shots come close to. Over the ground it is farther out: that goes on for miles, and lies in thin layers. */
const NEAR = { usual: 0.3, over: 2.5 } as const;
/** Over how long the camera's own speed is measured for the smear, in milliseconds. */
const GLANCE = 8;

const ahead = new Vector3();
const before = new Vector3();

/**
 * Draws the launch in the refit bay's studio: its scene, through whichever
 * shot is on. It builds the scene when first drawn, and keeps it until
 * `clear`, which gives the studio back as it was.
 */
export class LaunchStage {
  private scene: LaunchScene | null = null;
  /** What was drawn last, for the browser tests. */
  report: { readonly shot: ShotName | StillName } = { shot: 'lower' };

  constructor(
    private readonly choice: MechChoice,
    private readonly plan: Plan,
    private readonly cues: Cues,
  ) {}

  /** Builds everything and draws all of it once, unseen, so that no shot has to wait for the graphics card. */
  prepare(studio: Studio, tuning: Tuning): void {
    if (this.scene) return;
    const scene = (this.scene = new LaunchScene(this.choice, this.plan, this.cues, {
      shadow: false,
      decals: true,
    }));
    scene.pose({ shot: 'lower', ms: 0, dt: 0, still: true }, studio.camera, tuning);
    scene.showAll();
    this.dress(studio, tuning, false);
    studio.stand(scene.root);
    studio.draw(tuning, 0);
  }

  draw(studio: Studio, width: number, height: number, full: Tuning, moment: Moment): void {
    this.prepare(studio, full);
    const { scene, cues } = this;
    if (!scene) return;
    const { still } = moment;
    const picture = still ? stillAt(moment.ms, cues) : null;
    const ms = picture?.ms ?? moment.ms;
    const shot = picture?.name ?? shotAt(ms, cues);
    this.report = { shot };
    // A still picture does not whip by, so the way out keeps the light it has at the muzzle.
    const tuning = levelled(full, shot, still && shot === 'out' ? cues.muzzle : ms, cues);
    const outside = !isInside(shot);
    this.dress(studio, tuning, outside);
    studio.stand(scene.root);
    const { camera } = studio;
    camera.aspect = width / height;
    camera.near = shot === 'under' ? NEAR.over : NEAR.usual;
    camera.far = outside ? FAR.outside : FAR.inside;
    camera.clearViewOffset();
    const view = viewOf(shot, scene.scene(ms), tuning.launchCamera.rideRoll);
    const look = tuning.launchCamera;
    const shake = still ? ([0, 0, 0] as const) : shakeAt(ms, flowAt(ms, cues) / 1000, cues, look);
    this.aim(camera, view, shake);
    const smear = still ? NONE : this.smearOf(camera, shot, view, ms, tuning);
    scene.pose({ shot, ms, dt: moment.dt, still }, camera, tuning);
    const light = tuning.launchLight;
    dull(1 - light.shine);
    studio.draw(tuning, moment.dt, {
      exposure: tuning.stage.exposure * (outside ? light.exposureOut : light.exposureIn),
      cold: light.coldGlow,
      smear,
    });
    dull(0);
  }

  /** The studio's own lamps and reflections, turned down for this set. */
  private dress(studio: Studio, { launchLight: light }: Tuning, outside: boolean): void {
    studio.dim(light.studio, outside ? light.outside : light.environment);
  }

  private aim(
    camera: Studio['camera'],
    view: View,
    shake: readonly [number, number, number],
  ): void {
    // A narrow page would cut the mech's sides off: there the lens widens.
    const narrow = Math.max(1, 1.5 / camera.aspect);
    camera.fov = Math.min(120, (2 * Math.atan(Math.tan((view.fov * RAD) / 2) * narrow)) / RAD);
    camera.updateProjectionMatrix();
    camera.position.set(...view.at);
    camera.up.set(0, 1, 0);
    camera.lookAt(...view.to);
    camera.rotateZ(view.roll * RAD + shake[2] * RAD);
    camera.rotateY(shake[0] * RAD);
    camera.rotateX(shake[1] * RAD);
    camera.updateMatrixWorld();
  }

  /** How far the picture is dragged while the lens is open, by where what is ahead of the camera now was a moment ago. */
  private smearOf(
    camera: Studio['camera'],
    shot: ShotName,
    view: View,
    ms: number,
    tuning: Tuning,
  ): Smear {
    const { launchCamera: look } = tuning;
    const rush = this.rushAt(shot, ms, look);
    const { scene, cues } = this;
    if (!scene || look.shutterMs <= 0 || ms - GLANCE < cues.shots[shot].from)
      return [0, 0, rush, 0];
    const was = viewOf(shot, scene.scene(ms - GLANCE), look.rideRoll);
    scene.scene(ms);
    ahead
      .set(...view.to)
      .sub(camera.position)
      .normalize();
    before
      .set(...was.to)
      .sub(ahead.clone().set(...was.at))
      .normalize();
    const turned = ahead
      .set(...view.to)
      .sub(camera.position)
      .normalize()
      .angleTo(before);
    // A camera that merely follows does not smear what it follows.
    if (turned < 0.012) return [0, 0, rush, 0];
    before.add(camera.position).project(camera);
    const share = look.shutterMs / GLANCE / 2;
    const length = Math.hypot(before.x, before.y / camera.aspect) * share;
    const most = look.mostSmear * Math.min(1, look.mostSmear / Math.max(1e-3, length));
    const drag =
      Math.min(length, most) / Math.max(1e-3, Math.hypot(before.x, before.y / camera.aspect));
    return [before.x * drag, before.y * drag, rush, view.follows ?? 0];
  }

  /** How far the picture is drawn outward from its middle: by the ride, and by the fall. */
  private rushAt(shot: ShotName, ms: number, look: Tuning['launchCamera']): number {
    const { shots, burn, cloud, clear, brake, beat } = this.cues;
    const { from, to } = shots.ride;
    if (shot === 'ride') return look.rush * (0.5 + (ms - from) / (to - from));
    if (shot === 'air')
      return (
        look.rushAir * smooth(span(ms, burn, cloud)) * (1 - smooth(span(ms, cloud, shots.air.to)))
      );
    if (shot === 'under') return look.rushGround * smooth(span(ms, clear + beat, brake + beat));
    return 0;
  }

  /**
   * Takes everything away and gives the studio back as it was. What comes next is drawn a frame
   * later. With `dark` the canvas is black until then: a launch cut short may be shaded by its
   * words, which go now, and what was left would flash up. Without it the last picture stays.
   */
  clear(studio: Studio, tuning: Tuning, dark: boolean): void {
    if (this.scene) this.scene.root.visible = false;
    if (dark) studio.draw(tuning, 0, { exposure: 0 });
    this.scene?.dispose();
    this.scene = null;
    studio.dim(1, 1);
    const { camera } = studio;
    Object.assign(camera, { fov: FOV, near: 0.5, far: 160 });
    camera.up.set(0, 1, 0);
    camera.updateProjectionMatrix();
  }
}

const NONE: Smear = [0, 0, 0, 0];
