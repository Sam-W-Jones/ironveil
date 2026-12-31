import { Vector3 } from 'three';
import type { Tuning } from '../config/tuning';
import type { LegJets } from '../models/forms/legJets';
import { SIDES, type FlightMotion, type Side } from '../models/motion';
import { placeOutlet } from '../models/part';
import type { LegJet } from '../models/rig';
import { Downwash } from './downwash';
import type { Flightwork } from './flightwork';
import { closed } from './footwork';
import { markColour, type MarkLook } from './marks';
import type { Moment } from './moment';
import { sectorLight } from './sectorLight';
import { roomYOf } from './space';

/** How one kind of thruster burns, beside the usual one. */
interface Burn {
  /** How long and how wide its flame is, how bright, and how far its light reaches. */
  readonly long: number;
  readonly wide: number;
  readonly bright: number;
  readonly pool: number;
  /** How much of its rest it burns with: a skirt works all the time. */
  readonly rest: number;
  /** How much dust it drives out. */
  readonly dust: number;
}

/** The last throws no light at all: see `threads`. */
const BURN: Readonly<Record<LegJets, Burn>> = {
  bell: { long: 1, wide: 2.5, bright: 1, pool: 1, rest: 1, dust: 1 },
  needle: { long: 1.3, wide: 2.3, bright: 1.5, pool: 0.72, rest: 0.8, dust: 0.7 },
  skirt: { long: 0.62, wide: 2.4, bright: 0.5, pool: 1.5, rest: 1.5, dust: 2.4 },
  slip: { long: 0, wide: 0, bright: 0, pool: 0, rest: 1.4, dust: 1.1 },
};

/** How much of the work of holding it up each piece does, next to a sole. */
const HOLDS = { foot: 1, shin: 0.5, pelvis: 0.3 } as const;

/** How far below a sole its light still shows on the floor, in pixels, for a mech as large as yours. */
const POOL_HEIGHT = 46;

/** How far a nozzle turns by itself toward the way the push has to come from, and how much of that it does toward the floor at rest. */
const GIMBAL = 0.45;
const REST_GIMBAL = 0.7;

/** The furthest from under a foot that its blast is taken to meet the floor, in pixels: beyond that, its light would seem to be something else's. */
const FARTHEST = 18;

const from = new Vector3();
const way = new Vector3();
const blast = new Vector3();
const up = new Vector3(0, 1, 0);

/** How many threads rise to a foot that burns nothing, and how long one takes, in seconds. */
const THREADS = 5;
const THREAD_TIME = 0.75;

/** Where the thrusters of one foot blow on the floor, all of them together. */
interface Under {
  x: number;
  z: number;
  wayX: number;
  wayZ: number;
  effort: number;
  near: number;
  count: number;
}

const nothing = (): Under => ({ x: 0, z: 0, wayX: 0, wayZ: 0, effort: 0, near: 0, count: 0 });

/** What a mech's thrusters are asked for in one moment. */
export interface Demand {
  readonly flight: FlightMotion;
  readonly work: Flightwork;
  readonly dashing: boolean;
  /** How large the mech is drawn, in pixels for a unit of its model. */
  readonly scale: number;
}

const holdOf = ({ piece }: LegJet): number =>
  piece === 'pelvis' ? HOLDS.pelvis : piece.endsWith('Foot') ? HOLDS.foot : HOLDS.shin;

/** Which leg a thruster is in. Those in the hips go by where they are. */
export const sideOf = (jet: LegJet): Side =>
  jet.piece === 'pelvis'
    ? jet.at.x >= 0
      ? 'left'
      : 'right'
    : jet.piece.startsWith('left')
      ? 'left'
      : 'right';

/**
 * What holds a mech up and pushes it along, and what that does under it: a
 * flame at every thruster in its legs, longest on the side it is pushed
 * from, light on the floor under each foot, and dust driven out from there.
 */
export class Thrusters {
  readonly downwash = new Downwash();
  /** How hard each burns now, from 0 to 1. */
  private readonly burning: number[] = [];
  private readonly looks = new Map<string, MarkLook>();
  /** How hard they all work together, for the ear: 0 out, about 1 at full speed. */
  effort = 0;

  /** Puts them all out at once. */
  douse(): void {
    this.burning.length = 0;
    this.effort = 0;
  }

  /** Draws them for a mech whose legs have `jets` of one `kind`. */
  draw(jets: readonly LegJet[], kind: LegJets, demand: Demand, moment: Moment): void {
    const { flight, dashing, scale } = demand;
    const { tuning, time, dt } = moment;
    const look = tuning.jets;
    const burn = BURN[kind];
    const under = { left: nothing(), right: nothing() };
    const large = scale / tuning.stage.modelScale;
    let total = 0;
    jets.forEach((jet, i) => {
      placeOutlet(jet, from, way);
      const wanted = this.wanted(jet, burn, demand, moment);
      const was = this.burning[i] ?? 0;
      const rate = (wanted > was ? look.growMs : look.fadeMs) / 1000;
      const now = (this.burning[i] = was + (wanted - was) * closed(dt, rate));
      total += now;
      const side = sideOf(jet);
      if (flight.legs[side].dead > 0.5 && !jet.piece.endsWith('Foot'))
        this.downwash.blow(moment, 10 + i, 'smoke', from.x, from.y, from.z, 0, 0, flight.air * 0.5);
      if (now < 0.02) return;
      const flicker = 0.88 + 0.12 * Math.sin(time * 71 + i * 2.4) * Math.sin(time * 43 + i);
      this.gimbal(demand.work);
      if (burn.long > 0) {
        const most = (dashing ? look.dashPx : look.flamePx) * large;
        const length = most * now * burn.long * flicker;
        const width = jet.size * scale * burn.wide;
        moment.marks.jet(from, way, length, width, this.flame(moment, burn.bright), 1);
      }
      if (jet.piece.endsWith('Foot')) this.gather(under[side], now * flicker, large);
    });
    this.effort = flight.air * (total / Math.max(1, jets.length));
    SIDES.forEach((side, i) => {
      if (under[side].count > 0) this.ground(i, under[side], burn, large, moment);
    });
    this.downwash.draw(moment, sectorLight(moment.world).floor);
  }

  /** How hard a thruster at `from` that blows along `way` should burn. */
  private wanted(jet: LegJet, burn: Burn, demand: Demand, { tuning, time }: Moment): number {
    const { flight, work, dashing } = demand;
    const hold = holdOf(jet);
    // It pushes the way it does not blow.
    const push = Math.max(0, -(way.x * work.pushX + way.z * work.pushZ));
    const rest = tuning.jets.rest * hold * burn.rest;
    // In a dash they all burn with everything they have, the ones that push it most of all.
    const effort = dashing ? 0.55 + 0.45 * Math.min(1, push * 1.6) : Math.min(1, rest + push * 1.2);
    const { dead } = flight.legs[sideOf(jet)];
    if (dead < 0.02) return flight.air * effort;
    // One that is out coughs now and then.
    const cough = Math.sin(time * 6.1) * Math.sin(time * 2.7) > 0.55 ? 0.8 : 0;
    return flight.air * (effort * (1 - dead) + cough * dead * hold);
  }

  /** Turns `way` toward where the blast is wanted: against the push, and down. */
  private gimbal({ pushX, pushZ }: Flightwork): void {
    const push = Math.max(REST_GIMBAL, Math.min(1, Math.hypot(pushX, pushZ)));
    blast.set(-pushX, -0.75, -pushZ).normalize();
    way.lerp(blast, GIMBAL * push).normalize();
  }

  /** Adds what one of a foot's thrusters does to the floor. */
  private gather(under: Under, effort: number, large: number): void {
    const height = Math.max(0, from.y);
    // Leaning far over, it blows along the floor rather than at it.
    const run = Math.min(FARTHEST * large, height / Math.max(0.35, -way.y));
    under.x += from.x + way.x * run;
    under.z += from.z + way.z * run;
    under.wayX += way.x;
    under.wayZ += way.z;
    under.effort += effort;
    under.near += Math.max(0, 1 - height / (POOL_HEIGHT * large));
    under.count += 1;
  }

  /** The light and the dust where the blast of foot number `foot` meets the floor. */
  private ground(foot: number, under: Under, burn: Burn, large: number, moment: Moment): void {
    const { tuning, marks, space } = moment;
    const share = 1 / under.count;
    const [x, z] = [under.x * share, under.z * share];
    const [effort, near] = [under.effort * share, under.near * share];
    if (burn.pool > 0) {
      const { poolPx, poolLight, castColor } = tuning.jets;
      const radius = poolPx * large * burn.pool * (0.75 + 0.35 * Math.min(1.3, effort));
      const bright = poolLight * Math.sqrt(burn.bright);
      const pool = this.look(`pool ${castColor} ${bright}`, () => ({
        colour: markColour(castColor, bright),
        alpha: 1,
        soft: 1,
        light: 1,
      }));
      marks.light(x, roomYOf(space, z), radius, pool, near * Math.min(1, 0.35 + effort * 0.65));
      const [wayX, wayZ] = [under.wayX * share, under.wayZ * share];
      this.downwash.blow(moment, foot, 'out', x, 0, z, wayX, wayZ, effort * near * burn.dust);
      return;
    }
    // Dust goes in under this one, not out.
    this.downwash.blow(moment, foot, 'in', x, 0, z, 0, 0, Math.min(1, effort) * burn.dust);
    this.threads(foot, x, z, effort, moment);
  }

  private threads(foot: number, x: number, z: number, effort: number, moment: Moment): void {
    const { threadColor } = moment.tuning.jets;
    const look = this.look(`thread ${threadColor}`, () => threadLook(moment.tuning));
    drawThreads(foot, x, z, effort, moment, look);
  }

  private flame({ tuning }: Moment, bright: number): MarkLook {
    const { glow } = tuning.jets;
    const { hotColor } = tuning.sparks;
    return this.look(`flame ${hotColor} ${glow * bright}`, () => ({
      colour: markColour(hotColor, glow * bright),
      alpha: 1,
      flame: true,
      light: 1,
    }));
  }

  private look(key: string, make: () => MarkLook): MarkLook {
    let look = this.looks.get(key);
    if (!look) this.looks.set(key, (look = make()));
    return look;
  }
}

export const threadLook = ({ jets }: Tuning): MarkLook => ({
  colour: markColour(jets.threadColor),
  alpha: 0.6,
  flame: true,
});

/** How high the threads go under a mech in a fight, in pixels. */
export const THREAD_RISE = 16;

/**
 * What rises to a foot that burns nothing: a few dull threads, closing in on
 * it as they go up. They come from the floor to a mech in a fight, and to one
 * that is higher from as far below it as `span` says, up to `to`.
 */
export function drawThreads(
  foot: number,
  x: number,
  z: number,
  effort: number,
  { marks, time, tuning }: Moment,
  look: MarkLook,
  to = THREAD_RISE,
  span = to,
): void {
  const { threadPx } = tuning.jets;
  const long = threadPx * Math.max(1, (span / THREAD_RISE) * 0.6);
  for (let i = 0; i < THREADS; i++) {
    const turn = time / THREAD_TIME + i / THREADS + foot * 0.37;
    const t = turn - Math.floor(turn);
    const angle = i * 2.4 + Math.floor(turn) * 1.9 + foot;
    const out = 13 * (1 - t) ** 1.5;
    from.set(x + Math.cos(angle) * out, to - span * (1 - t), z + Math.sin(angle) * out);
    way.set(-Math.cos(angle) * 0.4, 1, -Math.sin(angle) * 0.4).normalize();
    const share = Math.sin(Math.PI * t) * Math.min(1, 0.4 + effort);
    marks.jet(from, t < 0.05 ? up : way, long * (0.5 + 0.8 * t), 4.5, look, share);
  }
}

/** Which side of a mech is out, as its legs are offline: always the same one, so that it can be learnt. */
export const DEAD_SIDE: Side = SIDES[1];
