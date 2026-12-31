import { Color, Group, Vector3, type PointLight } from 'three';
import type { Tuning } from '../../config/tuning';
import type { SceneBook } from '../../data/sceneContent';
import type {
  Actor,
  CueDef,
  SceneDef,
  SceneSound,
  ShotDef,
  StanceKind,
} from '../../data/sceneSchemas';
import type { Mech } from '../../models/mech';
import type { Enemy } from '../../sim/enemies';
import type { Dust } from '../dust';
import type { Moment } from '../moment';
import { sectorLight } from '../sectorLight';
import { depthOf, type Space, type StageView } from '../space';
import type { StagedEnemy, StagedMech, Staging } from '../staging';
import type { Blocking } from './blocking';
import { Cast, type Homes } from './cast';
import { CuePlayer, type CueStage } from './cuePlayer';
import { Lines, type Strung } from './lines';
import { SceneCamera } from './sceneCamera';
import { Scenery } from './scenery';

/** Everything a showing of a scene is made from. */
export interface Showing {
  readonly scene: SceneDef;
  readonly poses: SceneBook['poses'];
  readonly blocking: Blocking;
  /** Its shots, for the way it is blocked. */
  readonly shots: readonly ShotDef[];
  readonly space: Space;
  /** Where everyone is by the simulation. */
  readonly homes: Homes;
  /** Whose place is the scene's mark. */
  readonly mark: Actor;
  readonly tuning: Tuning;
  readonly dust: Dust;
  /** Its lines of light, and what each is strung to. */
  readonly strung: readonly Strung[];
  /** Only the part of it that is shown to those who have seen it. */
  readonly brief: boolean;
  /** Without a moving camera, for those who asked for less movement. */
  readonly still: boolean;
  /** Called with each sound as it comes. */
  readonly heard: (sound: SceneSound) => void;
}

/** How long a showing takes from its beginning to its end, in seconds, had it not been cut short. */
export function secondsOf(
  { kind, length, brief }: SceneDef,
  { scenes }: Tuning,
  pace: number,
  short: boolean,
): number {
  if (short && brief > 0) return scenes.briefMs / 1000 / (1 - brief);
  const usual = { landing: scenes.landingMs, entrance: scenes.entranceMs, end: scenes.endMs };
  return (usual[kind] * length * pace) / 1000;
}

/** Whether a cue for legs of one kind suits these. */
const legsOf = (stance: StanceKind | undefined) =>
  stance === 'floating' ? 'floating' : 'touching';

/**
 * One showing of a scripted scene. It has a clock of its own, as the
 * simulation's stands still, and tells the stage where everyone is by it.
 * It changes nothing in the world, and at its end everyone stands where the
 * simulation has always had them.
 */
export class SceneRun implements Staging {
  /** What it stands on the stage. */
  readonly root: Group;
  readonly seconds: number;
  dt = 0;
  private time: number;
  private readonly eye: SceneCamera;
  /** The cues that suit your legs. */
  private readonly played: readonly CueDef[];
  private readonly cues: CuePlayer;
  private readonly scenery: Scenery;
  private readonly lines: Lines;
  private readonly cast: Cast;
  private readonly unit: number;
  /** When the last blow came, in seconds, and how hard it was. */
  private blow = { at: -100, strength: 0 };
  private drawnMech: Mech | null = null;

  constructor(private readonly show: Showing) {
    const { scene, blocking, tuning, space, mark, homes, still, brief } = show;
    this.seconds = secondsOf(scene, tuning, blocking.pace, brief);
    this.time = brief ? scene.brief * this.seconds : 0;
    this.unit = tuning.stage.modelScale;
    const { x, y } = homes[mark] ?? { x: 0, y: 0 };
    const markAt = new Vector3(x, 0, depthOf(space, y));
    this.cast = new Cast(scene, show.poses, homes, blocking, space, this.unit, markAt);
    this.eye = new SceneCamera(show.shots, blocking, still);
    const touches = legsOf(homes.mech?.stance);
    this.played = scene.cues.filter(({ legs }) => !legs || legs === touches);
    this.cues = new CuePlayer(this.played, tuning.mech.hitFlashMs > 0, brief ? scene.brief : -1);
    const roofs = this.played.filter((cue) => cue.kind === 'roof');
    this.scenery = new Scenery(scene.props, roofs, markAt, this.cast.placed, this.eye.homeAt);
    this.root = this.scenery.root;
    this.lines = new Lines(show.strung, markAt);
    this.follow();
  }

  get id(): string {
    return this.show.scene.id;
  }

  /** How far through it is, from 0 to 1. */
  get share(): number {
    return Math.min(1, this.time / this.seconds);
  }

  get done(): boolean {
    return this.time >= this.seconds;
  }

  get camera() {
    return this.eye.camera;
  }

  get ahead(): Vector3 {
    return this.eye.ahead;
  }

  get up(): Vector3 {
    return this.eye.up;
  }

  get mech(): StagedMech | null {
    return this.cast.mech;
  }

  enemy(enemy: Enemy): StagedEnemy | null {
    return this.cast.enemy(enemy);
  }

  /** How far the boss's fall has come: a scene may let it wait, or draw it out. */
  fallen(second: boolean): number | null {
    const { falls, secondFalls } = this.show.scene;
    const range = (second && secondFalls) || falls;
    if (!range) return null;
    const [from, to] = range;
    if (this.share <= to) return Math.max(0, (this.share - from) / Math.max(1e-6, to - from));
    // Its pieces go on falling, as fast as they would in the fight.
    return 1 + ((this.share - to) * this.seconds * 1000) / this.show.tuning.run.bossFallMs;
  }

  /** How much of the room's light is gone: it goes and comes back softly. */
  get dark(): number {
    const fade = this.show.tuning.scenes.darkMs / 1000 / this.seconds;
    let dark = 0;
    for (const cue of this.played) {
      if (cue.kind !== 'dark') continue;
      const { at, until, depth } = cue;
      // One that is there from the first moment does not have to come.
      const come = at === 0 ? 1 : (this.share - at) / fade;
      dark = Math.max(dark, depth * smooth(Math.min(come, (until + fade - this.share) / fade)));
    }
    return dark;
  }

  /** How far the camera is on its way back to the fight, from 0 to 1. */
  get home(): number {
    return this.eye.homeShare(this.share);
  }

  /** How long it has played, in seconds. */
  get shownFor(): number {
    const { scene, brief } = this.show;
    return this.time - (brief ? scene.brief * this.seconds : 0);
  }

  /** How far the picture has come up out of the dark. */
  get light(): number {
    const { openMs } = this.show.tuning.scenes;
    return openMs > 0 ? Math.min(1, (this.shownFor * 1000) / openMs) : 1;
  }

  /** The words at the foot of the picture now. */
  get caption(): { text: string; under: string } | null {
    const { share } = this;
    for (const cue of this.played) {
      if (cue.kind !== 'caption' || share < cue.at || share >= cue.until) continue;
      return { text: cue.text, under: cue.under ?? '' };
    }
    return null;
  }

  /** Moves its clock on, and everyone with it. */
  advance(seconds: number): void {
    this.dt = Math.min(seconds, this.seconds - this.time);
    this.time += this.dt;
    this.follow();
  }

  /** Aims the camera. `play` is what the fight's own would show. */
  aim(play: StageView): void {
    const { unit, cast } = this;
    const place = { space: this.show.space, unit, along: cast.along.bind(cast), play };
    this.eye.aim(this.share, place, this.shaking());
  }

  draw(moment: Moment, mech: Mech | null, lamp: PointLight): void {
    const { tuning } = moment;
    const { dust } = this.show;
    this.drawnMech = mech;
    const stage = this.cueStage();
    this.scenery.pose(this.share, stage, moment);
    this.lines.draw(this.share, stage, moment);
    this.cues.play(this.share, this.dt, stage, moment, mech);
    this.cues.lend(lamp, tuning);
    airLight(moment, colour, shade);
    this.cues.light(tuning, dust, colour, shade);
  }

  private follow(): void {
    const { lagMs } = this.show.tuning.scenes;
    this.cast.follow(this.share, lagMs / 1000 / this.seconds);
  }

  /** How far a blow has thrown the picture: it swings and dies away, and begins a little after the blow. */
  private shaking(): { x: number; y: number } {
    const { tuning, still } = this.show;
    const { shakePx, shakeMs, shakeHz, shakeLagMs } = tuning.scenes;
    const since = this.time - this.blow.at - shakeLagMs / 1000;
    const share = since / (shakeMs / 1000);
    // The setting that stops the fight's shaking stops this too.
    if (still || share < 0 || share >= 1 || tuning.camera.shake <= 0) return STILL;
    const far = shakePx * this.blow.strength * (1 - share) ** 2.2 * (1 - this.home);
    const turn = since * shakeHz * Math.PI * 2;
    shaken.x = Math.sin(turn * 0.83 + 1) * far * 0.6;
    shaken.y = Math.cos(turn) * far;
    return shaken;
  }

  private cueStage(): CueStage {
    const { show, unit, seconds, cast, scenery } = this;
    return {
      unit,
      seconds,
      dust: show.dust,
      spot: (who, on, by) => {
        const prop = on === 'prop' ? scenery.spot() : null;
        const from = prop ?? cast.spot(who, on, this.drawnMech);
        return from.clone().add(cast.directed(...by).multiplyScalar(unit));
      },
      toward: (way) => cast.directed(...way).normalize(),
      goes: (who, at) => cast.goes(who, at),
      play: show.heard,
      shake: (strength) => {
        // A little one does not cut a great one short.
        const left = 1 - (this.time - this.blow.at) / (show.tuning.scenes.shakeMs / 1000);
        if (strength < this.blow.strength * left ** 2) return;
        this.blow = { at: this.time, strength };
      },
    };
  }

  dispose(): void {
    this.scenery.dispose();
  }
}

/** Eased from 0 to 1. */
const smooth = (t: number): number => {
  const share = Math.min(1, Math.max(0, t));
  return share * share * (3 - 2 * share);
};

const colour = new Color();
const shade = new Color();
const lampColour = new Color();
const STILL = { x: 0, y: 0 };
const shaken = { x: 0, y: 0 };

/** What dust looks like in the sector's light: from above, and in its own shade. */
function airLight({ world, tuning }: Moment, top: Color, under: Color): void {
  const { sceneDust, light } = tuning;
  const { key, keyColor, lamp } = sectorLight(world);
  // It hangs in the light of the whole room, so it takes only some of the key's colour, and is never quite dark.
  top.set('#ffffff').lerp(lampColour.set(keyColor), sceneDust.tint);
  top.multiplyScalar(key * sceneDust.keyLight + sceneDust.least);
  lampColour.set(light.lampColor).multiplyScalar(lamp * sceneDust.lampLight);
  top.add(lampColour).multiply(lampColour.set(sceneDust.color));
  under.copy(top).multiplyScalar(sceneDust.shade);
}
