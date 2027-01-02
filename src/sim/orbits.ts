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
 * round through everything, and hurts what it touches again and again. Once the
 * rings are full, each new one sends the oldest where you point, as the bullet
 * its pattern makes. Until then one in a few goes there itself, the first before
 * any joins. Let go, and the rest follow one after another.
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
  /** Until there are as many, one shot in this many flies, the first of them before any joins. */
  readonly oneIn: number;
  /** How fast they go round, in pixels a second. */
  readonly speed: number;
  readonly againMs: number;
  /** With the trigger free, one leaves each mech's rings this often. */
  readonly goMs: number;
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

/** Puts every bullet from number `from` on, which one arm has just fired, on a ring round the mech that fired it, `before` having been fired since the press. One in a few goes straight on instead while there is still room. */
export function joinOrbit(
  world: World,
  settings: OrbitSettings,
  who: number,
  from: number,
  aimAt: Point | null,
  before: number,
): void {
  const { playerBullets: store } = world;
  const centre = centreOf(world, who);
  if (!centre) return;
  if (before % settings.oneIn === 0 && circling(store, who, from) < settings.most) return;
  for (let i = from; i < store.count; i++) {
    if (circling(store, who) >= settings.most) letOldestGo(world, who, aimAt, store.pierce[i]);
    store.orbit[i] = roomIn(store, settings, who);
    store.centre[i] = who;
    store.round[i] = 0;
    store.phase[i] = Math.atan2(store.y[i] - centre.y, store.x[i] - centre.x);
    store.pierce[i] = HIT_MEMORY - 1;
  }
}

/** How far out the innermost ring with a place to spare is. */
function roomIn(store: BulletStore, { radius, ringGap, perRing }: OrbitSettings, who: number) {
  for (let out = radius; ; out += ringGap) {
    let there = 0;
    for (let i = 0; i < store.count; i++) {
      if (store.orbit[i] === out && store.centre[i] === who) there += 1;
    }
    if (there < perRing) return out;
  }
}

/** How many circle one of you, of the first `among` bullets. */
function circling(store: BulletStore, who: number, among = store.count): number {
  let count = 0;
  for (let i = 0; i < among; i++) {
    if (store.orbit[i] > 0 && store.centre[i] === who) count += 1;
  }
  return count;
}

const centreOf = ({ player }: World, who: number): Mover | undefined =>
  who === 0 ? player : player.strange.doubles[who - 1];

/** Returns whether there was one to go. */
function letOldestGo(world: World, who: number, aimAt: Point | null, pierce: number): boolean {
  const { playerBullets: store } = world;
  let oldest = -1;
  for (let i = 0; i < store.count; i++) {
    if (store.orbit[i] === 0 || store.centre[i] !== who) continue;
    if (oldest < 0 || store.round[i] > store.round[oldest]) oldest = i;
  }
  if (oldest >= 0) letGo(world, oldest, aimAt, pierce);
  return oldest >= 0;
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

/** Carries them round for one step, before the bullets fly, and lets them go one by one once the trigger is free. */
export function stepOrbits(
  world: World,
  stats: MechStats,
  held: boolean,
  aimAt: Point | null,
): void {
  const { playerBullets: store, player, tally, content } = world;
  const slot = GEAR_SLOTS.find((each) => stats.guns[each]?.orbit);
  const gun = slot && stats.guns[slot];
  const settings = gun?.orbit;
  // The next press begins afresh, with one that flies.
  if (slot && !held) player.weapon.guns[slot].volleys = 0;
  const pierce = content.patterns.get(gun?.patternId ?? '')?.pierce ?? 0;
  if (settings && !held && world.tick % Math.max(1, Math.round(stepsIn(settings.goMs))) === 0) {
    for (let who = 0; who <= player.strange.doubles.length; who++) {
      if (letOldestGo(world, who, aimAt, pierce)) tally.strange.orbitsLetGo += 1;
    }
  }
  for (let i = 0; i < store.count; i++) {
    if (store.orbit[i] === 0) continue;
    const centre = centreOf(world, store.centre[i]);
    // Without the gun, or the mech they circle, nothing holds them.
    if (!settings || !centre) {
      letGo(world, i, aimAt, pierce);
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
}
