import type { Point } from '../data/schemas';
import type { MechStats } from './build';
import { makerOf } from './bullets';
import { throwDisc } from './discus';
import { isTarget, type Enemy } from './enemy';
import { harm } from './enemyHits';
import { flare, nearestTo } from './gear';
import { hurtId } from './pair';
import { clearBullets } from './pulse';
import { GEAR_SLOTS, type GearSlot } from './slots';
import { stepsIn } from './time';
import { firstBack, headAs, serves } from './worn';
import type { World } from './world';

/** What follows from a hit of yours: marks, and what goes by them. */

const isSlot = (id: string | null): id is GearSlot => GEAR_SLOTS.includes(id as GearSlot);

/** Notes a hit from an arm in `slot`, and counts two guns' hits at once for more than two. */
export function noteHit(
  world: World,
  stats: MechStats,
  enemy: Enemy,
  slot: GearSlot,
  damage: number,
): void {
  const { player, tick, enemies } = world;
  const { hits } = player.gear;
  const id = hurtId(enemy);
  hits[slot] = { id, tick, damage };
  const feed = firstBack(stats, 'feed')?.part;
  if (!feed?.sync || !serves(feed, stats.guns[slot])) return;
  const { withinMs, counts } = feed.sync;
  for (const other of GEAR_SLOTS) {
    const mark = hits[other];
    if (other === slot || !mark || mark.id !== id || !serves(feed, stats.guns[other])) continue;
    if (tick - mark.tick > stepsIn(withinMs)) continue;
    // Both have been counted once: the rest is what makes them this many.
    harm(enemy, ((mark.damage + damage) / 2) * (counts - 2), false, enemies);
    hits[slot] = hits[other] = null;
    flare(world, 'both', enemy);
    return;
  }
}

/** The same for one of your bullets, by who fired it. */
export function noteBulletHit(world: World, stats: MechStats, enemy: Enemy, i: number): void {
  const { playerBullets: bullets } = world;
  const slot = makerOf(bullets, i);
  if (!isSlot(slot)) return;
  noteHit(world, stats, enemy, slot, bullets.damage[i]);
  if (stats.guns[slot]?.patternId !== undefined) {
    dangerClose(world, stats, slot, { x: bullets.x[i], y: bullets.y[i] });
  }
}

/**
 * The same for what an arm does all round a place, as a shell or a point that
 * lets go: of those it reached, the nearest is marked. `slot` is whose it is.
 */
export function noteRound(
  world: World,
  stats: MechStats,
  slot: string | null,
  foes: readonly Enemy[],
  at: Point,
  radius: number,
): void {
  if (!isSlot(slot)) return;
  const enemy = nearestTo(foes, at, radius);
  if (enemy) noteHit(world, stats, enemy, slot, 0);
}

/** A blow of the melee arm in `slot`, on the first enemy it struck: your other arms may follow it, and a raised shield may fly. */
export function noteStrike(world: World, stats: MechStats, slot: GearSlot, enemy: Enemy): void {
  const { player } = world;
  const id = hurtId(enemy);
  // Only guns make more of two hits at once, so how hard this was is of no use.
  noteHit(world, stats, enemy, slot, 0);
  const followMs = headAs(stats, 'near')?.followMs;
  if (followMs !== undefined) {
    if (player.gear.follow?.id !== id) flare(world, 'follow', enemy);
    player.gear.follow = { id, left: Math.ceil(stepsIn(followMs)) };
  }
  throwDisc(world, stats, slot, enemy);
}

/** Danger close: a missile or a shell that ends near you clears the enemy bullets round it. */
export function dangerClose(
  world: World,
  stats: MechStats,
  slot: GearSlot | null,
  at: Point,
): void {
  const director = headAs(stats, 'director');
  if (!director?.clears) return;
  if (slot !== null && !serves(director, stats.guns[slot])) return;
  const { player, enemyBullets } = world;
  const { within, radius } = director.clears;
  if (Math.hypot(at.x - player.x, at.y - player.y) > within) return;
  clearBullets(enemyBullets, at.x, at.y, radius);
  flare(world, 'clear', at, radius);
}

/** Relay: when a marked enemy goes down, the mark passes to whatever is nearest to it. */
export function relayMarks(world: World, stats: MechStats): void {
  if (!headAs(stats, 'director')?.relay) return;
  const { player, dead, enemies, tick, tuning } = world;
  const { hits } = player.gear;
  for (const slot of GEAR_SLOTS) {
    const mark = hits[slot];
    const fallen = mark && dead.find((enemy) => hurtId(enemy) === mark.id);
    if (!fallen) continue;
    const next = nearestTo(enemies, fallen, Infinity, (e) => !isTarget(e, tuning.enemies));
    hits[slot] = next && { id: hurtId(next), tick, damage: 0 };
    if (next) {
      const angle = Math.atan2(next.y - fallen.y, next.x - fallen.x);
      flare(world, 'relay', fallen, Math.hypot(next.x - fallen.x, next.y - fallen.y), angle);
    }
  }
}
