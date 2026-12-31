import type { Point } from '../data/schemas';
import type { MechStats } from './build';
import type { BulletStore } from './bullets';
import { HIT_MEMORY } from './limits';
import type { Mover } from './hits';
import { GEAR_SLOTS } from './slots';
import { STEPS_PER_SECOND, stepsIn } from './time';
import type { World } from './world';

/**
 * Shots that circle you (Phase 12: a gun's `orbit`). While the trigger is held
 * each joins the others in rings round the mech that fired it, goes round and
 * round through everything, and hurts what it touches again and again. Let go,
 * and all of them fly where you point, as the bullets their pattern makes. With
 * more than there is room for, the oldest flies.
 *
 * A bullet in a ring is kept among the others. `orbit` is how far out its ring
 * is, and 0 for one that flies; `centre` is whom it circles, 0 for you and 1 up
 * for each of your doubles; `phase` is where on the ring it is, in radians; and
 * `round` is how many steps it has circled.
 */
export interface OrbitSettings {
  readonly radius: number;
  readonly ringGap: number;
  readonly perRing: number;
  readonly most: number;
  /** How fast they go round, in pixels a second. */
  readonly speed: number;
  readonly againMs: number;
}

/** How many steps one takes from the barrel out to its ring, and how much of the way the barrel is. */
const OUT_STEPS = 10;
const BARREL_SHARE = 0.4;

/** Puts bullet i where it is on its ring, or on its way out to it. */
function placeOn(store: BulletStore, i: number, centre: Mover): void {
  const out = Math.min(1, store.round[i] / OUT_STEPS);
  const far = store.orbit[i] * (BARREL_SHARE + (1 - BARREL_SHARE) * out);
  store.x[i] = centre.x + Math.cos(store.phase[i]) * far;
  store.y[i] = centre.y + Math.sin(store.phase[i]) * far;
}

/** Puts every bullet from number `from` on, which one arm has just fired, on a ring round the mech that fired it. */
export function joinOrbit(
  world: World,
  settings: OrbitSettings,
  who: number,
  from: number,
  aimAt: Point | null,
): void {
  const { playerBullets: store } = world;
  const centre = centreOf(world, who);
  if (!centre) return;
  for (let i = from; i < store.count; i++) {
    const already = circling(store, who);
    const { pierce } = store;
    if (already >= settings.most) letOldestGo(world, who, aimAt, pierce[i]);
    const ring = Math.floor(Math.min(already, settings.most - 1) / settings.perRing);
    store.orbit[i] = settings.radius + ring * settings.ringGap;
    store.centre[i] = who;
    store.round[i] = 0;
    store.phase[i] = Math.atan2(store.y[i] - centre.y, store.x[i] - centre.x);
    store.pierce[i] = HIT_MEMORY - 1;
  }
}

/** How many circle one of you. */
function circling(store: BulletStore, who: number): number {
  let count = 0;
  for (let i = 0; i < store.count; i++) {
    if (store.orbit[i] > 0 && store.centre[i] === who) count += 1;
  }
  return count;
}

const centreOf = ({ player }: World, who: number): Mover | undefined =>
  who === 0 ? player : player.strange.doubles[who - 1];

function letOldestGo(world: World, who: number, aimAt: Point | null, pierce: number): void {
  const { playerBullets: store } = world;
  let oldest = -1;
  for (let i = 0; i < store.count; i++) {
    if (store.orbit[i] === 0 || store.centre[i] !== who) continue;
    if (oldest < 0 || store.round[i] > store.round[oldest]) oldest = i;
  }
  if (oldest >= 0) letGo(world, oldest, aimAt, pierce);
}

/** Sends one off to the aim point from where it is, at its own speed. What it hit on its ring it can hit again, and it pierces `pierce`. */
function letGo(world: World, i: number, aimAt: Point | null, pierce: number): void {
  const { playerBullets: store, player } = world;
  const at = aimAt && Math.hypot(aimAt.x - store.x[i], aimAt.y - store.y[i]) > 1 ? aimAt : null;
  const angle = at ? Math.atan2(at.y - store.y[i], at.x - store.x[i]) : player.aim;
  const speed = Math.hypot(store.vx[i], store.vy[i]);
  store.vx[i] = Math.cos(angle) * speed;
  store.vy[i] = Math.sin(angle) * speed;
  store.orbit[i] = 0;
  store.pierce[i] = pierce;
  store.hits[i] = 0;
}

/** Carries them round for one step, before the bullets fly, or lets them all go once the trigger is free. */
export function stepOrbits(
  world: World,
  stats: MechStats,
  held: boolean,
  aimAt: Point | null,
): void {
  const { playerBullets: store, tally, content } = world;
  const gun = GEAR_SLOTS.map((slot) => stats.guns[slot]).find((each) => each?.orbit);
  const settings = gun?.orbit;
  const pierce = content.patterns.get(gun?.patternId ?? '')?.pierce ?? 0;
  let gone = 0;
  for (let i = 0; i < store.count; i++) {
    if (store.orbit[i] === 0) continue;
    const centre = centreOf(world, store.centre[i]);
    if (!held || !settings || !centre) {
      letGo(world, i, aimAt, pierce);
      gone += 1;
      continue;
    }
    store.prevX[i] = store.x[i];
    store.prevY[i] = store.y[i];
    store.round[i] += 1;
    store.phase[i] += settings.speed / STEPS_PER_SECOND / store.orbit[i];
    const again = store.round[i] % Math.ceil(stepsIn(settings.againMs)) === 0;
    if (again || store.hits[i] >= HIT_MEMORY - 1) store.hits[i] = 0;
    store.pierce[i] = HIT_MEMORY - 1;
    placeOn(store, i, centre);
  }
  if (gone > 0) tally.strange.orbitsLetGo += 1;
}
