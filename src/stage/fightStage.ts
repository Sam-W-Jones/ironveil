import { Color, OrthographicCamera, Scene } from 'three';
import type { Tuning } from '../config/tuning';
import { statsOf, type World } from '../sim/world';
import { STEPS_PER_SECOND } from '../sim/time';
import type { Burst } from './effects';
import { EnemyActors, type EnemyReport } from './enemyActor';
import { FightLights } from './fightLights';
import { FightMarks } from './fightMarks';
import { MechActor, type MechReport } from './mechActor';
import type { Moment } from './moment';
import type { Picture } from './picture';
import { shapesToBuild } from './prepare';
import { RoomModel } from './roomModel';
import { SalvageActors } from './salvageActors';
import type { Space, StageView } from './space';
import { aimStageCamera } from './stageCamera';

/** A gap in the simulation's clock longer than this is a new world, not a slow frame. */
const LONGEST_GAP = 0.25;

/** What the fight shows, for the browser tests, which cannot tell a 3D model by its pixels. */
export interface FightReport {
  readonly mech: MechReport;
  readonly enemies: readonly EnemyReport[];
  /** How many parts lie on the floor. */
  readonly salvage: number;
}

/** The space the tuning asks for. */
export const spaceOf = (look: Tuning['stage']): Space => ({
  tilt: (look.tiltDeg * Math.PI) / 180,
  plane: look.planeHeight,
});

/** The fight in 3D: the room and everything in it, seen from high up. It reads the world and never changes it. */
export class FightStage {
  readonly scene = new Scene();
  readonly camera = new OrthographicCamera();
  private readonly lights = new FightLights();
  private readonly marks: FightMarks;
  private readonly mech = new MechActor();
  private readonly enemies = new EnemyActors();
  private readonly salvage = new SalvageActors();
  private room: RoomModel | null = null;
  /** What the room was last built from. */
  private made = '';
  private space: Space;
  /** True for the first few frames, while shapes are still being built ahead of need. */
  preparing = true;
  /** The shapes still to build, one a frame, or null before the first. */
  private building: Generator<void> | null = null;
  /** The simulation's clock when it was last drawn, in seconds. */
  private lastTime = 0;

  constructor(
    private readonly picture: Picture,
    tuning: Tuning,
  ) {
    this.space = spaceOf(tuning.stage);
    this.marks = new FightMarks(this.space);
    this.scene.environment = picture.environment;
    this.scene.add(
      this.lights.root,
      this.marks.root,
      this.mech.root,
      this.enemies.root,
      this.salvage.root,
    );
  }

  /**
   * Takes every look from the tuning: after a change, or on entering a room.
   * The room itself is built again only when something it is made of changed,
   * since that takes far longer than a frame.
   */
  build(world: World): void {
    const { stage, floor, view } = world.tuning;
    const { shadowMap, pixelRatio } = this.picture.level;
    this.space = spaceOf(stage);
    this.marks.aim(this.space);
    this.scene.background = new Color(view.background);
    this.scene.environmentIntensity = stage.reflections;
    this.lights.set(stage, shadowMap);
    const scale = Math.max(1, Math.min(2, pixelRatio * (window.devicePixelRatio || 1)));
    const made = JSON.stringify([world.arena, this.space, floor, scale, shadowMap > 0]);
    if (this.room && made === this.made) return;
    this.made = made;
    this.room?.dispose();
    const { renderer } = this.picture;
    this.room = new RoomModel(renderer, world.arena, this.space, floor, scale, shadowMap > 0);
    this.scene.add(this.room.root);
  }

  /** Draws the world `alpha` of the way through its last step, as `view` sees it. */
  draw(world: World, alpha: number, view: StageView): void {
    const { tuning } = world;
    const time = (world.tick - 1 + alpha) / STEPS_PER_SECOND;
    const gap = time - this.lastTime;
    // Nothing moves behind the refit bay, though the simulation still counts its steps.
    const dt = gap > 0 && gap < LONGEST_GAP && !world.refit ? gap : 0;
    this.lastTime = time;
    const { space, marks } = this;
    const mesh = { shadow: this.picture.level.shadowMap > 0, decals: false };
    const stats = statsOf(world);
    const moment: Moment = { world, stats, tuning, space, marks, alpha, time, dt, mesh };
    marks.begin(dt, tuning.sparks);
    this.mech.draw(moment);
    this.enemies.draw(moment);
    this.salvage.draw(moment);
    marks.end();
    aimStageCamera(this.camera, space, view);
    this.lights.follow(space, view);
    if (this.preparing) {
      this.building ??= shapesToBuild(world.content);
      this.preparing = !this.building.next().done;
    }
    this.picture.draw(this, tuning.stage.exposure, tuning.stage.bloom, dt);
  }

  /** Paints again what was painted once, after the graphics were lost: the next build does the room. */
  restore(): void {
    this.scene.environment = this.picture.environment;
    this.made = '';
  }

  /** What the fight shows now, for the browser tests. */
  report(): FightReport {
    return { mech: this.mech.report(), enemies: this.enemies.report(), salvage: this.salvage.size };
  }

  /** The deaths now showing, for the test hook. */
  bursts(): readonly Burst[] {
    return this.enemies.bursts();
  }

  dispose(): void {
    this.room?.dispose();
    this.mech.dispose();
    this.enemies.dispose();
    this.salvage.dispose();
    this.marks.dispose();
    this.lights.dispose();
  }
}
