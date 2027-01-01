import { Color, Vector3, type PointLight } from 'three';
import type { Tuning } from '../../config/tuning';
import type { CueDef, CueOf, SceneSound, Spot } from '../../data/sceneSchemas';
import type { Mech } from '../../models/mech';
import type { Dust } from '../dust';
import { markColour } from '../marks';
import type { Moment } from '../moment';
import { roomYOf, type Space } from '../space';
import { hotLooks } from '../tone';
import type { Blow } from './jolt';
import { drawLandingJets } from './sceneJets';

/** What a cue can ask of the scene it is in. Points are on the stage, in pixels. */
export interface CueStage {
  /** Where a spot is now, moved `by` along the scene's own directions. */
  spot(who: CueOf<'dust'>['who'], on: Spot, by: readonly [number, number, number]): Vector3;
  /** A direction by the scene's own: side, up and ahead. */
  toward(way: readonly [number, number, number]): Vector3;
  /** Where an actor will have gone from where it is now, by `at`. */
  goes(who: CueOf<'dust'>['who'], at: number): Vector3;
  /** Pixels to one model unit. */
  readonly unit: number;
  /** How long the scene is, in seconds. */
  readonly seconds: number;
  readonly dust: Dust;
  play(sound: SceneSound): void;
  shake(strength: number): void;
  /** Has the scene's own blow land at a point, felt so many model units off. */
  strike(at: Vector3, strength: number, reach: number): void;
  /** The way the camera looks. */
  readonly looks: Vector3;
  /** Where your mech touches the floor, or nearly does. */
  touches(): readonly Vector3[];
  /** That blow, once it has landed. */
  readonly blow: Blow | null;
  /** How many times as bright a point of the floor is for the light the cues throw on it, and the tint that light gives it. */
  lit(at: Vector3): number;
  tint(at: Vector3, out: Color): Color;
}

/** How quickly a fire takes and goes out, and a lamp, in seconds. */
const FLARE = 0.09;
const SWELL = 0.3;
/** How high the light of a fire or a blow stands over the floor, in model units. */
const LIGHT_HIGH = 5;

const glow = new Color();
const fireColour = new Color();

/**
 * Plays a scene's cues: each once, as its time comes, or for as long as it
 * lasts. What it throws about are the marks, sparks and scars of the fight,
 * and dust of the scenes' own.
 */
export class CuePlayer {
  private readonly hot = hotLooks();
  /** What is owed of cues that throw so many a second. */
  private readonly owed = new Map<CueDef, number>();
  /** The strongest light there is now, for the dust and the lamp. */
  private readonly fire = { at: new Vector3(), strength: 0, reach: 1, colour: '' };
  /** Until when the jets are heard, in seconds of the scene: a long burn is several sounds in a row. */
  private heard = -1;

  constructor(
    private readonly cues: readonly CueDef[],
    /** Whether bright flashes are wanted: without them, a blow only throws dust. */
    private readonly flashes: boolean,
    /** The time the cues have been played to: those before it are not. */
    private last = -1,
  ) {}

  /** Plays what falls between the last time and `time`, a share of the scene, `dt` seconds on. */
  play(time: number, dt: number, stage: CueStage, moment: Moment, mech: Mech | null): void {
    this.fire.strength = 0;
    for (const cue of this.cues) {
      const due = cue.at > this.last && cue.at <= time;
      const on = 'until' in cue && cue.until !== undefined && time >= cue.at && time < cue.until;
      switch (cue.kind) {
        case 'dust':
          if (cue.until === undefined ? due : on) this.dust(cue, dt, stage, moment.tuning);
          break;
        case 'sparks':
          if (cue.until === undefined ? due : on) this.sparks(cue, dt, stage, moment);
          break;
        case 'jets':
          if (on) this.jets(cue, time, stage, moment, mech);
          break;
        case 'flash':
          if (on && this.flashes) this.flash(cue, time, stage, moment);
          break;
        case 'lamp':
          if (on) this.lamp(cue, time, stage, moment);
          break;
        case 'mark':
          if (due) mark(cue, stage, moment);
          break;
        case 'shake':
          if (due) stage.shake(cue.strength);
          break;
        case 'sound':
          if (due) stage.play(cue.sound);
          break;
        case 'blow':
          if (due)
            stage.strike(onFloor(stage.spot(cue.who, cue.on, cue.by)), cue.strength, cue.reach);
          break;
        case 'roof':
        case 'floor':
        case 'scraps':
        case 'night':
        case 'caption':
        case 'dark':
        case 'line':
          // The scene itself has these: they are there before their time, or after it.
          break;
      }
    }
    this.last = time;
  }

  /** Moves the room's one lamp to the fire, for as long as it burns: another light would rebuild every material. */
  lend(lamp: PointLight, tuning: Tuning): void {
    const { at, strength, reach, colour } = this.fire;
    if (strength <= 0) return;
    const { sceneFire } = tuning;
    const own = lamp.intensity;
    const added = sceneFire.light * strength;
    fireColour.set(colour);
    lamp.color.lerp(fireColour, added / Math.max(1e-6, own + added));
    lamp.position.lerp(at, added / Math.max(1e-6, own + added));
    lamp.intensity = own + added;
    lamp.distance = Math.max(own > 0 ? lamp.distance : 0, reach * 2.4);
  }

  /** How many times as bright a point of the floor is for the strongest of its lights. */
  lit(point: Vector3, { sceneFire }: Tuning): number {
    const { at, strength, reach } = this.fire;
    const near = Math.max(0, 1 - Math.hypot(point.x - at.x, point.z - at.z) / reach);
    return 1 + strength * sceneFire.floor * near * near * (3 - 2 * near);
  }

  /** The colour of a point of the floor in that light, as bright as it would be without a colour. */
  tint(point: Vector3, out: Color, tuning: Tuning): Color {
    const all = this.lit(point, tuning);
    out.set(this.fire.colour || '#ffffff');
    const part = (channel: number): number => (1 + (all - 1) * channel) / all;
    return out.setRGB(part(out.r), part(out.g), part(out.b));
  }

  /** What the dust is lit by, besides the sector. */
  light(tuning: Tuning, dust: Dust, colour: Color, shade: Color): void {
    const { at, strength, reach, colour: hot } = this.fire;
    glow.set(hot || tuning.sparks.hotColor).multiplyScalar(strength * tuning.sceneDust.fireLight);
    dust.light(colour, shade, at, glow, reach * 1.3);
  }

  private dust(cue: CueOf<'dust'>, dt: number, stage: CueStage, tuning: Tuning): void {
    const { unit, dust } = stage;
    const { sceneDust } = tuning;
    const wake = cue.until !== undefined;
    const count = wake ? this.owe(cue, cue.count, dt) : cue.count;
    if (count <= 0) return;
    const at = stage.spot(cue.who, cue.on, cue.by);
    if (cue.shape !== 'puff') at.y = Math.min(at.y, unit * 0.4);
    dust.throw(at, {
      count,
      from: cue.shape === 'ring' ? unit * 1.6 : unit * 0.6,
      reach: cue.reach * unit,
      lift: cue.lift * cue.size * unit,
      size: cue.size * unit,
      life: (sceneDust.lifeMs / 1000) * (cue.shape === 'puff' ? 0.8 : 1),
      thick: Math.min(1, cue.thick * sceneDust.thick),
    });
  }

  private sparks(
    cue: CueOf<'sparks'>,
    dt: number,
    stage: CueStage,
    { marks, tuning }: Moment,
  ): void {
    const count = cue.until === undefined ? cue.count : this.owe(cue, cue.count, dt);
    if (count <= 0) return;
    const { sparks, scars } = tuning;
    marks.throw(stage.spot(cue.who, cue.on, cue.by), {
      count,
      along: stage.toward(cue.toward),
      spread: cue.spread,
      speed: cue.speed * stage.unit,
      life: (cue.stone ? 1.1 : 0.75) * (sparks.lifeMs / 480),
      width: cue.stone ? 1.5 : 0.8,
      colour: cue.stone ? scars.chipColor : sparks.hotColor,
      strength: cue.stone ? scars.chipStrength : 6,
      light: cue.stone ? 0 : 1,
    });
  }

  /** The flames it comes down on, their light, and their roar. */
  private jets(
    cue: CueOf<'jets'>,
    time: number,
    stage: CueStage,
    moment: Moment,
    mech: Mech | null,
  ): void {
    if (!mech) return;
    const { tuning, time: now } = moment;
    const { sceneFire } = tuning;
    const { unit, seconds } = stage;
    const since = (time - cue.at) * seconds;
    const left = (cue.until - time) * seconds;
    const flicker = 0.86 + 0.14 * Math.sin(now * 83) * Math.sin(now * 31);
    // What is there from the first moment does not have to come.
    const come = cue.at === 0 ? 1 : since / FLARE;
    const power = cue.power * Math.min(1, come, left / FLARE) * flicker;
    if (time * seconds >= this.heard) {
      stage.play('jets');
      this.heard = time * seconds + 0.42;
    }
    const lit = drawLandingJets(mech, power, unit, this.hot(tuning), moment);
    const under = stage.spot('mech', 'feet', [0, 0, 0]);
    const near = Math.max(0, 1 - under.y / (sceneFire.reach * 1.6));
    this.shine(under, power * near * lit, sceneFire.reach, moment);
  }

  private flash(cue: CueOf<'flash'>, time: number, stage: CueStage, moment: Moment): void {
    const share = (time - cue.at) / (cue.until - cue.at);
    const at = stage.spot(cue.who, cue.on, cue.by);
    this.shine(at, cue.strength * (1 - share) ** 2, cue.reach * stage.unit, moment);
  }

  /** A light that comes on, stays, and goes, where the cue has it and no lower. */
  private lamp(cue: CueOf<'lamp'>, time: number, stage: CueStage, moment: Moment): void {
    const swell = SWELL / stage.seconds;
    const come = cue.at === 0 ? 1 : (time - cue.at) / (cue.comes ?? swell);
    const share = Math.min(1, come, (cue.until - time) / swell);
    const at = stage.spot(cue.who, cue.on, cue.by);
    const strength = cue.strength * share * (2 - share);
    this.shine(at, strength, cue.reach * stage.unit, moment, cue.color, at.y);
  }

  /** Light on the floor under a point, and on what stands near it. */
  private shine(
    at: Vector3,
    strength: number,
    reach: number,
    { marks, tuning, space }: Moment,
    colour = tuning.sparks.hotColor,
    high = Math.max(at.y * 0.5, LIGHT_HIGH * tuning.stage.modelScale),
  ): void {
    if (strength <= 0) return;
    const look = {
      colour: markColour(colour, tuning.sceneFire.floor),
      ...{ alpha: 1, soft: 1, light: 1 },
    };
    marks.light(at.x, roomYOf(space, at.z), reach, look, strength);
    marks.light(at.x, roomYOf(space, at.z), reach * 0.4, look, strength);
    if (strength <= this.fire.strength) return;
    this.fire.strength = strength;
    this.fire.reach = reach;
    this.fire.colour = colour;
    this.fire.at.copy(at).setY(high);
  }

  /** How many a cue has to throw in this frame, when it throws so many a second. */
  private owe(cue: CueDef, rate: number, dt: number): number {
    const owed = (this.owed.get(cue) ?? 0) + rate * dt;
    const whole = Math.floor(owed);
    this.owed.set(cue, owed - whole);
    return whole;
  }
}

const onFloor = (at: Vector3): Vector3 => at.setY(0);

/** Leaves a mark on the floor under a spot, unless something stands there. */
function mark(cue: CueOf<'mark'>, stage: CueStage, { marks, space }: Moment): void {
  const { scars } = marks;
  const at = stage.spot(cue.who, cue.on, cue.by);
  const [x, y] = [at.x, roomYOf(space, at.z)];
  const reach = cue.reach * stage.unit;
  if (cue.mark === 'scorch') scars.scorch(x, y, reach, cue.dark);
  else if (cue.mark === 'crack') scars.crack(x, y, reach, cue.dark);
  else slid(cue, stage, x, y, space, scars);
}

/** Scratches from where a spot is now to where its owner is going. */
function slid(
  cue: CueOf<'mark'>,
  stage: CueStage,
  x: number,
  y: number,
  space: Space,
  scars: Moment['marks']['scars'],
): void {
  const until = cue.until ?? cue.at;
  const gone = stage.goes(cue.who, until);
  const seconds = (until - cue.at) * stage.seconds;
  const wide = cue.reach * stage.unit;
  scars.gouge(x, y, x + gone.x, y + roomYOf(space, gone.z), wide, cue.dark, seconds);
}
