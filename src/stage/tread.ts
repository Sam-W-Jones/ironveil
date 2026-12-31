import type { Machine } from '../models/machine';
import type { TrackState } from '../models/tracks';
import { Downwash } from './downwash';
import type { Moment } from './moment';
import { sectorLight } from './sectorLight';
import { roomYOf } from './space';

/** The speed over the ground, in model units a second, at which a track throws up all its dust. */
const FULL_SPEED = 28;
/** How far behind its middle a track's dust leaves it, in model units. */
const BEHIND = 1.3;
/** How wide the marks of a track and of a dragged foot are, in model units. */
const TRACK_WIDE = 1.35;
const DRAG_WIDE = 1.1;
/** How far off the floor the smoke of one that is out starts, in model units. */
const SMOKE_HEIGHT = 2.6;

/** Where the last mark of a track or a foot ended, on the floor of the stage. */
interface Trail {
  x: number;
  z: number;
}

/**
 * What a mech that stands on the floor does to it: dust where a foot comes
 * down, dust and marks behind a track, and smoke from what has given out.
 */
export class Tread {
  readonly dust = new Downwash();
  /**
   * How many times the first set of feet has come down so far, all of them
   * counted once. The sets take turns, so this is once a stride: every foot
   * at every step would be a rattle.
   */
  steps = 0;
  /** How fast its tracks run, from 0 to 1. */
  running = 0;
  private readonly lifted: boolean[] = [];
  private readonly trails: Trail[] = [];

  /** Call it after the pose, with the machine under the mech, how many pixels a unit of its model takes, and whether it is `down` on the floor. */
  draw(machine: Machine, moment: Moment, scale: number, down = true): void {
    if (down) {
      this.feet(machine, moment, scale);
      this.tracks(machine, moment, scale);
      if (moment.dt > 0) this.smoke(machine, moment, scale);
    } else {
      this.lifted.length = this.trails.length = 0;
      this.running = 0;
    }
    this.dust.draw(moment, sectorLight(moment.world).floor);
  }

  private feet({ falls, model, limp }: Machine, moment: Moment, scale: number): void {
    if (!falls) return;
    const { tread } = moment.tuning;
    const share = falls.feet.length > 4 ? 1 : tread.quadShare;
    let landed = false;
    falls.feet.forEach((foot, i) => {
      const up = foot.step !== null;
      if (this.lifted[i] && !up) {
        const puffs = Math.round(tread.stepPuffs * share);
        const reach = tread.stepReachPx * (0.6 + 0.4 * share);
        this.dust.burst(moment, foot.x * scale, foot.z * scale, puffs, reach);
        landed ||= model.legs?.legs[i].stand.set === 0;
      }
      this.lifted[i] = up;
    });
    if (landed) this.steps += 1;
    const drags = limp ? model.legs?.drags : undefined;
    if (drags === undefined) return;
    const { x, z } = falls.feet[drags];
    this.mark(drags, x * scale, z * scale, DRAG_WIDE * scale, 0, moment);
  }

  private tracks({ tracks, motion }: Machine, moment: Moment, scale: number): void {
    this.running = 0;
    if (!tracks) return;
    const { tread } = moment.tuning;
    const [sin, cos] = [Math.sin(motion.yaw), Math.cos(motion.yaw)];
    tracks.all.forEach((track, i) => {
      const x = (motion.x + track.x * cos + track.z * sin) * scale;
      const z = (motion.z + track.z * cos - track.x * sin) * scale;
      this.running += Math.min(1, Math.abs(track.pace) / FULL_SPEED) / tracks.all.length;
      this.kick(i, track, x, z, scale, moment);
      this.mark(i, x, z, TRACK_WIDE * scale, tread.markPx / 6, moment);
    });
  }

  /** The dust a track throws up behind it, and from all along it while it is dragged. */
  private kick(
    i: number,
    track: TrackState,
    x: number,
    z: number,
    scale: number,
    moment: Moment,
  ): void {
    if (moment.dt <= 0) return;
    const { trackDust, skidDust } = moment.tuning.tread;
    const back = -Math.sign(track.pace) * BEHIND * scale;
    const [wayX, wayZ] = [Math.sin(track.heading), Math.cos(track.heading)];
    const run = Math.min(1, Math.abs(track.pace) / FULL_SPEED);
    const skid = Math.min(1, track.skid / FULL_SPEED);
    const effort = run * run * trackDust + skid * skidDust;
    const [fromX, fromZ] = [x + wayX * back * (1 - skid), z + wayZ * back * (1 - skid)];
    const push = Math.sign(back) * 0.35 * run;
    this.dust.blow(moment, i, 'out', fromX, 0, fromZ, wayX * push, wayZ * push, effort);
  }

  /** Lays the next piece of a trail that has come as far as (x, z), in lengths of tuning.tread.markPx. */
  private mark(i: number, x: number, z: number, wide: number, bar: number, moment: Moment): void {
    const { marks, space, tuning } = moment;
    const { markPx, markDark, markMs } = tuning.tread;
    const from = (this.trails[i] ??= { x, z });
    const far = Math.hypot(x - from.x, z - from.z);
    // Further than that in one moment is a new place, not a trail.
    if (far > markPx * 3) Object.assign(from, { x, z });
    if (far < markPx || far > markPx * 3) return;
    const [y1, y2] = [roomYOf(space, from.z), roomYOf(space, z)];
    const bars = bar > 0 ? Math.max(1, Math.round(far / bar)) : 0;
    marks.scars.tread(from.x, y1, x, y2, wide, bars, markDark, markMs / 1000);
    Object.assign(from, { x, z });
  }

  /** Smoke from the leg or the side that has given out. */
  private smoke({ limp, falls, tracks, model, motion }: Machine, moment: Moment, scale: number) {
    if (!limp) return;
    const [sin, cos] = [Math.sin(motion.yaw), Math.cos(motion.yaw)];
    const drags = model.legs?.drags;
    const foot = drags === undefined ? undefined : falls?.feet[drags];
    if (foot) {
      // Half way out along the leg.
      const [x, z] = [(foot.x + motion.x) / 2, (foot.z + motion.z) / 2];
      this.dust.blow(moment, 8, 'smoke', x * scale, SMOKE_HEIGHT * scale, z * scale, 0, 0, 0.8);
      return;
    }
    tracks?.all.forEach((track, i) => {
      if (Math.sign(track.x) !== tracks.seized) return;
      const x = (motion.x + track.x * cos + track.z * sin) * scale;
      const z = (motion.z + track.z * cos - track.x * sin) * scale;
      this.dust.blow(moment, 8 + i, 'smoke', x, SMOKE_HEIGHT * scale, z, 0, 0, 0.5);
    });
  }
}
