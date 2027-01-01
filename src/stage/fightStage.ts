import { Color, OrthographicCamera, Scene, Vector3 } from 'three';
import { dull, veilRim, veilRimOf } from '../models/skinShader';
import type { Tuning } from '../config/tuning';
import { statsOf, type World } from '../sim/world';
import { airPace } from '../sim/sidePace';
import { STEPS_PER_SECOND } from '../sim/time';
import { fixedCover, type Arena } from '../sim/arena';
import { doorZones } from '../sim/doors';
import type { FallReport } from './bossFall';
import { CrateActors, type CrateReport } from './crateActors';
import { doorwayOf } from './doorways';
import type { Burst } from './effects';
import { EnemyActors, type EnemyReport } from './enemyActor';
import { Dust } from './dust';
import { FightLights } from './fightLights';
import { FightMarks } from './fightMarks';
import { Fixtures, type FixtureReport } from './fixtures';
import { Glows } from './glows';
import { floorLook } from './floorLook';
import { MechActor, type MechReport } from './mechActor';
import type { MechNoise } from './mechNoise';
import type { Moment } from './moment';
import { PartsShow } from './partsShow';
import type { Finish, Picture } from './picture';
import { shapesToBuild, workFor } from './prepare';
import { placeOf } from './place';
import { RoomModel } from './roomModel';
import { SalvageActors } from './salvageActors';
import { sectorLight } from './sectorLight';
import type { ScarReport, Scars } from './scars';
import { Strikes } from './scarWatch';
import { ShellActors } from './shellActors';
import type { Space, StageView } from './space';
import type { Staging } from './staging';
import { aimStageCamera } from './stageCamera';

/** A gap in the simulation's clock longer than this is a new world, not a slow frame. */
const LONGEST_GAP = 0.25;

/** What the fight shows, for the browser tests, which cannot tell a 3D model by its pixels. */
export interface FightReport {
  readonly mech: MechReport;
  readonly enemies: readonly EnemyReport[];
  /** A boss coming apart, or the wreck it left, or null. */
  readonly wreck: FallReport | null;
  /** How many parts lie on the floor. */
  readonly salvage: number;
  readonly fixtures: FixtureReport;
  readonly crates: readonly CrateReport[];
  /** Whether it is still building shapes ahead of their use, which takes a little of every frame. */
  readonly preparing: boolean;
  /** How many marks lie on the floor, and the most there may be. */
  readonly scars: ScarReport;
}

const looking = new Vector3();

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
  private readonly glows = new Glows();
  private readonly marks: FightMarks;
  /** What the scripted scenes throw up: it hangs on for a moment as the fight goes on. */
  readonly dust = new Dust();
  private readonly mech = new MechActor();
  private readonly parts = new PartsShow();
  private readonly enemies = new EnemyActors();
  private readonly shells = new ShellActors(this.enemies.telegraphs);
  private readonly salvage = new SalvageActors();
  private readonly strikes = new Strikes();
  private readonly crates = new CrateActors();
  private room: RoomModel | null = null;
  private fixtures: Fixtures | null = null;
  /** What the room was last built from. */
  private made = '';
  private walls: Arena['walls'] | null = null;
  /** Where the simulation's room is on the stage. */
  space: Space;
  /** True for the first few frames, while shapes are still being built ahead of need. */
  preparing = true;
  /** The shapes still to build, one a frame, or null before the first. */
  private building: Generator<void> | null = null;
  /** The simulation's clock when it was last drawn, in seconds. */
  private lastTime = 0;
  /** How long scripted scenes have played while that clock stood, in seconds: what idles goes on where it was. */
  private staged = 0;
  /** How strongly the room is mirrored in what stands in it. */
  private reflections = 0;
  /** The quality it was last drawn at: a new one has its own shaders. */
  private level: Picture['level'] | null = null;

  constructor(
    private readonly picture: Picture,
    tuning: Tuning,
  ) {
    this.space = spaceOf(tuning.stage);
    this.marks = new FightMarks(this.space);
    this.scene.environment = picture.environment;
    this.scene.add(
      this.lights.root,
      this.glows.lamp,
      this.marks.root,
      this.dust.mesh,
      this.mech.root,
      this.parts.root,
      this.enemies.root,
      this.shells.root,
      this.salvage.root,
      this.crates.root,
    );
  }

  /**
   * Takes every look from the tuning: after a change, or on entering a room.
   * The room itself is built again only when something it is made of changed,
   * since that takes far longer than a frame.
   */
  build(world: World): void {
    const { stage, view } = world.tuning;
    const { shadowMap, pixelRatio } = this.picture.level;
    this.space = spaceOf(stage);
    this.marks.aim(this.space);
    this.scene.background = new Color(view.background);
    const light = sectorLight(world);
    this.reflections = stage.reflections * light.reflections;
    this.lights.set(stage, light, shadowMap);
    const scale = Math.max(1, Math.min(2, pixelRatio * (window.devicePixelRatio || 1)));
    const shadow = shadowMap > 0;
    const look = floorLook(world);
    const { arena } = world;
    // A crate that breaks leaves the walls as they are, and nothing here is made of crates.
    const solid = [arena.walls, fixedCover(arena), arena.bench];
    const place = placeOf(world);
    this.crates.build(world, place, this.space, shadow);
    const made = JSON.stringify([
      solid,
      place,
      this.space,
      look,
      world.tuning.cover,
      scale,
      shadow,
    ]);
    if (this.room && made === this.made && this.walls === arena.walls) return;
    this.made = made;
    this.walls = arena.walls;
    this.room?.dispose();
    const { renderer } = this.picture;
    const doorways = doorZones(world).map(({ side, rect }) => doorwayOf(arena, side, rect));
    const plan = { arena, place, doorways };
    this.room = new RoomModel(renderer, plan, this.space, world.tuning, look, scale, shadow);
    this.fixtures?.dispose();
    this.fixtures = new Fixtures(world, this.space, shadow);
    this.scene.add(this.room.root, this.fixtures.root);
  }

  /**
   * Draws the world `alpha` of the way through its last step, as `view` sees
   * it, or as a scripted scene has it.
   */
  draw(world: World, alpha: number, view: StageView, staging: Staging | null = null): void {
    const { tuning } = world;
    const now = (world.tick - 1 + alpha) / STEPS_PER_SECOND;
    const gap = now - this.lastTime;
    // Nothing moves behind the refit bay, though the simulation still counts its steps.
    const passed = gap > 0 && gap < LONGEST_GAP && !world.refit ? gap : 0;
    const dt = passed + (staging?.dt ?? 0);
    this.staged += staging?.dt ?? 0;
    this.lastTime = now;
    const time = now + this.staged;
    const { space, marks } = this;
    const mesh = { shadow: this.picture.level.shadowMap > 0, decals: false };
    const stats = statsOf(world);
    const moment: Moment = {
      ...{ world, stats, tuning, space, marks, alpha, time, dt, mesh, staging },
      floor: staging && this.room?.floorPicture,
    };
    staging?.aim(view);
    if (staging) marks.face(staging.ahead, staging.up);
    else marks.aim(space);
    marks.begin(dt, tuning.sparks);
    marks.scars.begin(world, space, dt);
    // Its shader is built with the first frames, or the first scorch would wait for it.
    if (this.preparing || this.picture.level !== this.level) marks.scars.warm();
    this.level = this.picture.level;
    this.strikes.take(moment);
    if (this.picture.level.shotLight) this.glows.shots(moment);
    this.room?.show(staging && ((rect) => staging.leavesOut(rect)));
    this.fixtures?.draw(moment);
    this.mech.draw(moment);
    this.parts.draw(this.mech, moment);
    this.glows.carry(this.mech.x, this.mech.y, sectorLight(world), moment);
    this.enemies.draw(moment);
    this.shells.draw(moment);
    this.salvage.draw(moment);
    this.crates.draw(moment);
    staging?.draw(moment, this.mech.shown, this.glows.lamp);
    this.dust.step(dt);
    aimStageCamera(this.camera, space, view);
    const camera = staging?.camera ?? this.camera;
    this.dust.draw(staging?.ahead ?? camera.getWorldDirection(looking));
    marks.end();
    this.lights.follow(space, view);
    this.lights.dim(staging?.dark ?? 0);
    this.scene.environmentIntensity = this.reflections * (1 - (staging?.dark ?? 0));
    this.prepare(world);
    const { exposure, bloom } = tuning.stage;
    // Only a dark sector's mechs need an edge of light to stand off the floor; the refit bay draws with none.
    const { rimLight, rimBelow } = tuning.veil;
    veilRim(veilRimOf(rimLight, rimBelow, sectorLight(world).key));
    dull(staging?.matte ?? 0);
    const { scene } = this;
    const finish = { exposure, bloom, ...this.edge(moment), ...staging?.lens };
    this.picture.draw({ scene, camera }, finish, dt);
    veilRim(0);
    dull(0);
  }

  /** Spends a little time on the shapes that are not built yet. */
  prepare({ content, tuning }: World): void {
    if (!this.preparing) return;
    this.building ??= shapesToBuild(content, tuning.fall.pieces);
    this.preparing = workFor(this.building, tuning.stage.buildMs);
  }

  /**
   * What the Veil does to the picture's edge: more with each point of
   * exposure your parts carry, and most of its colour goes while a stillness
   * or a core holds the bullets back.
   */
  private edge({ world, stats, tuning }: Moment): Pick<Finish, 'drain' | 'dark'> {
    const { light, veil } = tuning;
    const slowed = 1 - airPace(world.player, stats);
    return {
      drain: Math.min(1, light.edgeDrain * stats.exposure + veil.stillDrain * slowed),
      dark: Math.min(0.6, light.edgeDark * stats.exposure),
    };
  }

  /** Paints again what was painted once, after the graphics were lost: the next build does the room. */
  restore(): void {
    this.scene.environment = this.picture.environment;
    this.made = '';
  }

  /** Puts what a scripted scene brings with it on the stage. The scene takes it away again. */
  hold(staging: Staging): void {
    this.dust.clear();
    this.scene.add(staging.root);
  }

  /** Goes back to play, where the mech stands by the simulation again. The dust of a scene cut short goes with it. */
  release(cutShort: boolean, hurry: number): void {
    if (cutShort) this.dust.clear();
    else this.dust.hurry(hurry);
    this.mech.release(cutShort);
  }

  /** Takes away every mark and spark there is, as though nothing had happened here yet. */
  wipe(): void {
    this.marks.clear();
  }

  /** Something else has your mech for now, and stands it still: it is at rest when it is seen here again. */
  settle(): void {
    this.mech.settle();
  }

  /** What stays on the floor, for the tests and the dev pages. */
  get scars(): Scars {
    return this.marks.scars;
  }

  /** What can be heard of your mech's legs now. */
  noise(): MechNoise {
    return this.mech.noise();
  }

  /** What the fight shows now, for the browser tests. */
  report(): FightReport {
    return {
      mech: this.mech.report(),
      enemies: this.enemies.report(),
      wreck: this.enemies.wreck(),
      salvage: this.salvage.size,
      fixtures: this.fixtures?.report() ?? { doors: [], bench: null, lift: null },
      crates: this.crates.report(),
      preparing: this.preparing,
      scars: this.marks.scars.report(),
    };
  }

  /** The deaths now showing, for the test hook. */
  bursts(): readonly Burst[] {
    return this.enemies.bursts();
  }

  dispose(): void {
    this.room?.dispose();
    this.fixtures?.dispose();
    this.mech.dispose();
    this.parts.dispose();
    this.enemies.dispose();
    this.shells.dispose();
    this.salvage.dispose();
    this.crates.dispose();
    this.marks.dispose();
    this.dust.dispose();
    this.glows.dispose();
    this.lights.dispose();
  }
}
