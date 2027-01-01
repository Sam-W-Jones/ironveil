import { Color, Group, Vector3, type PointLight } from 'three';
import type { Tuning } from '../../config/tuning';
import type { Rect } from '../../data/schemas';
import type { CueDef, SceneDef, SceneSound } from '../../data/sceneSchemas';
import type { Mech } from '../../models/mech';
import type { Enemy } from '../../sim/enemies';
import type { Dust } from '../dust';
import type { Moment } from '../moment';
import type { StageView } from '../space';
import type { Jolt, Lens, StagedEnemy, StagedMech, Staging } from '../staging';
import { airLight, putOut } from './airLight';
import type { Cast } from './cast';
import { CuePlayer, type CueStage } from './cuePlayer';
import { joltOf, type Blow } from './jolt';
import { castOf, leftOutOf, markOf, type Blocked, type LeftOut } from './leftOut';
import { Lines, type Strung } from './lines';
import { SceneCamera } from './sceneCamera';
import { touchesOf } from './touches';
import { Scenery } from './scenery';

/** Everything a showing of a scene is made from. */
export interface Showing extends Blocked {
  readonly dust: Dust;
  /** Its lines of light, and what each is strung to in a room without some of its blocks. */
  readonly strung: (out: ReadonlySet<Rect>) => readonly Strung[];
  /** Called with each sound as it comes, and with how hard the scene's blow is as it lands. */
  readonly heard: (sound: SceneSound) => void;
  readonly struck: (strength: number) => void;
  /** Whether it follows straight on from the launch: its first picture is then a cut like any other. */
  readonly joins: boolean;
  /** How much of the room's light is taken from all of it, from 0 to 1, until it is back at the fight. */
  readonly dusk: number;
  /** Which of its many ways it goes. */
  readonly seed: number;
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
  lens: Lens = { smear: [0, 0, 0, 0], linger: 0 };
  private time: number;
  private readonly eye: SceneCamera;
  private readonly left: LeftOut;
  /** The cues that suit your legs. */
  private readonly played: readonly CueDef[];
  private readonly cues: CuePlayer;
  private readonly scenery: Scenery;
  private readonly lines: Lines;
  private readonly cast: Cast;
  private readonly unit: number;
  /** Where it begins, as a share of itself. */
  private readonly from: number;
  /** When the picture was last shaken, in seconds, and how hard. */
  private shaken = { at: -100, strength: 0 };
  /** The scene's own blow, once it has landed. */
  private blow: Blow | null = null;
  private drawnMech: Mech | null = null;

  constructor(private readonly show: Showing) {
    const { scene, blocking, tuning, homes, still, brief } = show;
    this.seconds = secondsOf(scene, tuning, blocking.pace, brief);
    this.from = brief ? scene.brief : 0;
    this.time = this.from * this.seconds;
    this.unit = tuning.stage.modelScale;
    const markAt = markOf(show);
    this.cast = castOf(show);
    this.eye = new SceneCamera(show.shots, blocking, still);
    const meets = homes.mech?.cushioned ? 'cushioned' : 'touching';
    this.played = scene.cues.filter(({ legs }) => !legs || legs === meets);
    this.cues = new CuePlayer(
      this.played,
      tuning.mech.hitFlashMs > 0,
      this.from > 0 ? this.from : -1,
    );
    this.scenery = new Scenery(
      scene.props,
      this.played,
      markAt,
      this.cast.placed,
      this.eye.homeAt,
      show.seed,
    );
    this.root = this.scenery.root;
    this.left = leftOutOf(show);
    this.lines = new Lines(show.strung(this.left.blocks), markAt);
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
    const { show, played, share, home } = this;
    const fade = show.tuning.scenes.darkMs / 1000 / this.seconds;
    // From above it is as light as the fight.
    return Math.max(putOut(played, share, fade), show.dusk * (1 - smooth(home * 1.5 - 0.5)));
  }

  get matte(): number {
    return this.show.scene.matte * (1 - smooth(this.home * 1.5 - 0.5));
  }

  /** How far the camera is on its way back to the fight, from 0 to 1. */
  get home(): number {
    return this.eye.homeShare(this.share);
  }

  get back(): number {
    const { hudBack } = this.show.tuning.scenes;
    return Math.max(0, (this.home - hudBack) / (1 - hudBack));
  }

  /** How long it has played, in seconds. */
  get shownFor(): number {
    return this.time - this.from * this.seconds;
  }

  /** How far the picture has come up out of the dark. After the launch there is none: it is a cut like any other. */
  get light(): number {
    if (this.show.joins) return 1;
    const { openMs } = this.show.tuning.scenes;
    return openMs > 0 ? Math.min(1, (this.shownFor * 1000) / openMs) : 1;
  }

  /**
   * The words at the foot of the picture now, and for how many ms they have
   * been up and have yet to be. A scene shown in brief starts with them up.
   */
  get caption(): { text: string; under: string; age: number; left: number } | null {
    const { share, seconds } = this;
    const start = this.show.brief ? this.show.scene.brief : 0;
    for (const cue of this.played) {
      if (cue.kind !== 'caption' || share < cue.at || share >= cue.until) continue;
      const age = (share - Math.max(cue.at, start)) * seconds * 1000;
      const left = (cue.until - share) * seconds * 1000;
      return { text: cue.text, under: cue.under ?? '', age, left };
    }
    return null;
  }

  /** Moves its clock on, and everyone with it. */
  advance(seconds: number): void {
    this.dt = Math.min(seconds, this.seconds - this.time);
    const { time, dt } = this;
    // In short steps, so that a slow frame does not leap over a landing; and always at least one, or a scene might never reach its end.
    const steps = Math.max(1, Math.ceil((dt * 1000) / this.show.tuning.scenes.stepMs));
    for (let i = 1; i <= steps; i++) {
      this.time = time + (i < steps ? (dt * i) / steps : dt);
      this.follow();
    }
  }

  /** Aims the camera. `play` is what the fight's own would show. */
  aim(play: StageView): void {
    const { unit, cast, left } = this;
    const place = { space: this.show.space, unit, along: cast.along.bind(cast), play };
    left.follow(this.share, play);
    this.eye.aim(this.share, place, this.shaking(), left.cut);
    const { scene, tuning } = this.show;
    // A mech that falls would trail itself. By the time the fight goes on, nothing trails.
    const lingers = scene.kind === 'landing' ? 0 : tuning.scenes.lingerMs * (1 - this.home);
    this.lens = this.eye.open(this.dt, lingers, tuning.scenes);
  }

  leavesOut(rect: Rect): boolean {
    return this.left.has(rect);
  }

  jolt(rect: Rect): Jolt | null {
    const { blow, time, unit, show } = this;
    return blow && joltOf(blow, rect, time, show.space, unit, show.tuning.sceneFloor);
  }

  draw(moment: Moment, mech: Mech | null, lamp: PointLight): void {
    const { tuning } = moment;
    const { dust } = this.show;
    this.drawnMech = mech;
    const stage = this.cueStage();
    this.lines.draw(this.share, stage, moment);
    this.cues.play(this.share, this.dt, stage, moment, mech);
    this.scenery.pose(this.share, stage, moment);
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
    const since = this.time - this.shaken.at - shakeLagMs / 1000;
    const share = since / (shakeMs / 1000);
    // The setting that stops the fight's shaking stops this too.
    if (still || share < 0 || share >= 1 || tuning.camera.shake <= 0) return STILL;
    const far = shakePx * this.shaken.strength * (1 - share) ** 2.2 * (1 - this.home);
    const turn = since * shakeHz * Math.PI * 2;
    thrown.x = Math.sin(turn * 0.83 + 1) * far * 0.6;
    thrown.y = Math.cos(turn) * far;
    return thrown;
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
        const left = 1 - (this.time - this.shaken.at) / (show.tuning.scenes.shakeMs / 1000);
        if (strength < this.shaken.strength * left ** 2) return;
        this.shaken = { at: this.time, strength };
      },
      strike: (at, strength, reach) => {
        this.blow = { at, when: this.time, strength, reach };
        show.struck(strength);
      },
      looks: this.eye.ahead,
      touches: () => (this.drawnMech ? touchesOf(this.drawnMech, unit) : []),
      blow: this.blow,
      lit: (at) => this.cues.lit(at, show.tuning),
      tint: (at, out) => this.cues.tint(at, out, show.tuning),
    };
  }

  dispose(): void {
    this.scenery.dispose();
    this.show.dust.solid = [];
  }
}

/** Eased from 0 to 1. */
const smooth = (t: number): number => {
  const share = Math.min(1, Math.max(0, t));
  return share * share * (3 - 2 * share);
};

const colour = new Color();
const shade = new Color();
const STILL = { x: 0, y: 0 };
const thrown = { x: 0, y: 0 };
