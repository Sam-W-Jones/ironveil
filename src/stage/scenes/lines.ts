import { Vector3 } from 'three';
import type { Tuning } from '../../config/tuning';
import type { CueOf } from '../../data/sceneSchemas';
import { lookMaker } from '../looks';
import { markColour, type MarkLook } from '../marks';
import type { Moment } from '../moment';
import { roomYOf } from '../space';
import type { CueStage } from './cuePlayer';

/** A line of light as a scene has it, and how far off the thing is that it is strung to, in model units. */
export interface Strung {
  readonly cue: CueOf<'line'>;
  readonly reach: number;
}

/** In how many straight pieces a line that hangs is drawn. */
const PIECES = 12;
/** How far each of them reaches over the next, as a share of its length. */
const JOIN = 0.05;
/** How far over the floor one lies that has fallen, in model units. */
const LIES = 0.25;

const [near, far, from, to, way] = [1, 2, 3, 4, 5].map(() => new Vector3()) as [
  Vector3,
  Vector3,
  Vector3,
  Vector3,
  Vector3,
];

/**
 * Lines of light, strung from what a scene is about to the walls and the
 * cover round it. Each shoots across, hangs taut, and may be let go: then
 * its near end drops, and it lies on the floor and goes out.
 */
export class Lines {
  private readonly looks = lineLooks();

  constructor(
    private readonly lines: readonly Strung[],
    /** The scene's mark, on the stage's floor. */
    private readonly mark: Vector3,
  ) {}

  draw(time: number, stage: CueStage, moment: Moment): void {
    const { tuning } = moment;
    const { growMs, dropMs, dieMs } = tuning.sceneLines;
    const { unit, seconds } = stage;
    const since = (then: number, ms: number): number =>
      Math.max(0, ((time - then) * seconds * 1000) / Math.max(1, ms));
    for (const { cue, reach } of this.lines) {
      if (time < cue.at || time >= (cue.until ?? 1)) continue;
      const angle = (cue.way * Math.PI) / 180;
      way.copy(stage.toward([Math.sin(angle), 0, Math.cos(angle)]));
      near.copy(stage.spot(cue.who, cue.on, cue.by)).addScaledVector(way, cue.out * unit);
      far.copy(this.mark).addScaledVector(way, reach * unit);
      far.y = cue.high * unit;
      const grown = Math.min(1, since(cue.at, growMs));
      const slack = cue.slack === undefined ? 0 : since(cue.slack, dropMs);
      const left = cue.slack === undefined ? 1 : 1 - Math.min(1, since(cue.slack, dieMs));
      // A hum that is not quite even, and a flare as it is let go.
      const strength = cue.strength * left * (1 + (slack > 0 ? 0.8 * (1 - Math.min(1, slack)) : 0));
      this.one(grown, slack, strength, moment, unit);
    }
  }

  /** One line, `grown` of the way across, from the wall inward, `slack` of the way down, and as bright as `strength`. */
  private one(grown: number, slack: number, strength: number, moment: Moment, unit: number): void {
    if (strength <= 0) return;
    const { marks, tuning, space } = moment;
    const { width, glow } = tuning.sceneLines;
    const { heart, halo, end, pool } = this.looks(tuning);
    // It falls as anything does, and its near end draws back a little as it goes.
    const fallen = Math.min(1, slack * slack);
    const pieces = slack > 0 ? PIECES : 1;
    const at = (share: number, out: Vector3): Vector3 => {
      out.lerpVectors(near, far, share);
      const whip = Math.sin(share * 9 + slack * 11) * (1 - fallen) * Math.min(1, slack) * 0.5;
      const hangs = (1 - share) * near.y + 4 * share * (1 - share) * far.y * 0.6;
      out.y = Math.max(LIES * unit, out.y - hangs * fallen + whip * unit * (1 - share));
      return out;
    };
    const begins = Math.max(1 - grown, 0.12 * fallen);
    at(begins, from);
    for (let i = 1; i <= pieces; i++) {
      at(begins + ((1 - begins) * i) / pieces, to);
      const long = from.distanceTo(to);
      if (long > 1e-3) {
        way.subVectors(to, from).divideScalar(long);
        // Each fades at its ends, so they lie over one another a little.
        const over = pieces > 1 ? long * JOIN : 0;
        from.addScaledVector(way, -over);
        marks.jet(from, way, long + 2 * over, glow * unit, halo, strength * 0.5);
        marks.jet(from, way, long + 2 * over, width * unit, heart, strength);
      }
      from.copy(to);
    }
    marks.light(far.x, roomYOf(space, far.z), tuning.sceneLines.reach, pool, strength);
    marks.inAir(far, glow * unit * 0.9, end, strength);
  }
}

const lineLooks = (): ((tuning: Tuning) => Record<'heart' | 'halo' | 'end' | 'pool', MarkLook>) =>
  lookMaker(
    ({ sceneLines }) => sceneLines.color,
    ({ sceneLines: { color } }) => ({
      heart: { colour: markColour(color, 2.4), alpha: 1, soft: 0.5, light: 0.9, band: true },
      halo: { colour: markColour(color, 0.7), alpha: 0.35, soft: 1, light: 1, band: true },
      end: { colour: markColour(color, 1.2), alpha: 0.7, soft: 1, light: 1 },
      pool: { colour: markColour(color, 0.9), alpha: 1, soft: 1, light: 1 },
    }),
  );
