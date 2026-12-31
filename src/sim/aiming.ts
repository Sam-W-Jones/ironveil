import type { Point } from '../data/schemas';
import { isDown } from './armour';
import type { MechStats } from './build';
import { droneMount } from './drones';
import { isTarget, type Enemy } from './enemy';
import { markedOne } from './gear';
import { nearestBullet } from './hunters';
import { isLifted } from './lift';
import { isMelee } from './meleeStats';
import { armMount } from './mounts';
import { hurtId } from './pair';
import { nextPattern } from './scanner';
import { isClear, nearestInSight } from './sight';
import { GEAR_SLOTS, perSlot, type GearSlot, type PerSlot } from './slots';
import { stepsIn } from './time';
import type { GunSettings } from './weapon';
import { headAs, serves } from './worn';
import type { World } from './world';

/**
 * What each arm goes for in this step, for those that do not simply go where
 * you point: arms that aim themselves, and those a head or a coupling aims.
 */

/** What an arm goes for: an enemy, with the id marks keep it by, or a mere place. */
export interface Aimed extends Point {
  readonly id?: number;
  /** Whether the arm points there. A missile leaves the way you point, and turns. */
  readonly points: boolean;
}

/** What each arm goes for, or null for one that goes where you point, or has nothing to go for. */
export function aimTargets(world: World, stats: MechStats): PerSlot<Aimed | null> {
  const found: Record<GearSlot, Aimed | null> = perSlot(() => null);
  if (isDown(world.player.armour) || isLifted(world.player)) return found;
  const taken: number[] = [];
  for (const slot of GEAR_SLOTS) {
    const gun = stats.guns[slot];
    if (!gun) continue;
    const enemy = byItself(world, slot, gun) ?? seen(world, slot, gun, stats, taken);
    if (enemy) {
      taken.push(hurtId(enemy));
      found[slot] = at(enemy);
    } else if (gun.now?.orAt) {
      const { x, y } = gun.now.orAt;
      found[slot] = { x, y, points: true };
    } else if (gun.auto && gun.sweep && headAs(stats, 'near')?.reflex) {
      found[slot] = bulletInReach(world, gun.sweep.radius);
    }
  }
  for (const slot of GEAR_SLOTS) {
    const gun = stats.guns[slot];
    if (!gun || found[slot]) continue;
    if (gun.calledIn) found[slot] = found[droneOf(stats) ?? slot];
    else found[slot] = directed(world, slot, gun, stats);
  }
  return found;
}

const at = (enemy: Enemy): Aimed => ({ x: enemy.x, y: enemy.y, id: hurtId(enemy), points: true });

/** The slot of the first drone, or undefined with none. */
export const droneOf = ({ guns }: Pick<MechStats, 'guns'>): GearSlot | undefined =>
  GEAR_SLOTS.find((slot) => guns[slot]?.auto !== undefined && guns[slot].family === 'drone');

/** What an arm that aims itself goes for: the nearest enemy in its range with a clear line, or the one it is sent onto. */
function byItself(world: World, slot: GearSlot, gun: GunSettings): Enemy | null {
  if (gun.now?.onto !== undefined) return markedOne(world.enemies, gun.now.onto);
  return gun.auto ? inRange(world, slot, gun, 0, world.enemies) : null;
}

/** The nearest of some enemies to drone `k` of an arm that aims itself, or to you for one that strikes. */
function inRange(
  { player, arena, content, tuning }: World,
  slot: GearSlot,
  gun: GunSettings,
  k: number,
  enemies: readonly Enemy[],
): Enemy | null {
  if (!gun.auto) return null;
  const from = isMelee(gun) ? player : droneMount(player, slot, gun, k, tuning.arms, tuning.drones);
  const width = content.patterns.get(gun.patternId ?? '')?.bulletRadius ?? 0;
  return nearestInSight(enemies, from, gun.auto.range, width, arena, tuning.enemies);
}

/** What the second drone of a pair goes for: another enemy than the first, or the same with no other. */
export function secondTarget(
  world: World,
  slot: GearSlot,
  gun: GunSettings,
  first: Aimed | null,
): Aimed | null {
  const others = world.enemies.filter((enemy) => hurtId(enemy) !== first?.id);
  const enemy = inRange(world, slot, gun, 1, others);
  return enemy ? at(enemy) : first;
}

/**
 * Where the melee arms strike now, slot by slot: at what each goes for when a
 * head has them strike by themselves, and where you point for the rest.
 */
export function strikeAims(
  world: World,
  stats: MechStats,
  aimAt: Point | null,
): PerSlot<Point | null> {
  const alone = GEAR_SLOTS.some((slot) => {
    const gun = stats.guns[slot];
    return gun?.auto !== undefined && isMelee(gun);
  });
  if (!alone) return perSlot(() => aimAt);
  const targets = aimTargets(world, stats);
  return perSlot((slot) => (stats.guns[slot]?.auto ? (targets[slot] ?? aimAt) : aimAt));
}

/** What a laser sight has a beam arm go for, leaving out what another has taken, if there is anything else. */
function seen(
  world: World,
  slot: GearSlot,
  { now, patternId }: GunSettings,
  stats: MechStats,
  taken: readonly number[],
): Enemy | null {
  const laser = headAs(stats, 'laser');
  if (!laser || !now?.seeks) return null;
  const { player, enemies, arena, content, tuning } = world;
  const from = armMount(player, slot, tuning.arms);
  const width = content.patterns.get(patternId ?? '')?.bulletRadius ?? 0;
  const { range } = now.seeks;
  const pick = (list: readonly Enemy[]): Enemy | null =>
    nearestInSight(list, from, range, width, arena, tuning.enemies);
  const free = laser.twoMinds ? enemies.filter((e) => !taken.includes(hurtId(e))) : enemies;
  const soon = laser.coldRead ? pick(free.filter((enemy) => isSoon(world, enemy))) : null;
  return soon ?? pick(free) ?? pick(enemies);
}

/** Whether an enemy's next shot is close. */
export function isSoon({ content, tuning }: World, enemy: Enemy): boolean {
  const next = nextPattern(enemy, content, tuning.enemies);
  return next !== null && next.steps <= stepsIn(tuning.together.soonMs);
}

/** The nearest enemy bullet a blade reaches, and nothing hides. */
function bulletInReach({ player, enemyBullets, arena }: World, radius: number): Aimed | null {
  const i = nearestBullet(enemyBullets, player.x, player.y, radius);
  if (i < 0) return null;
  const place = { x: enemyBullets.x[i], y: enemyBullets.y[i], points: true };
  return isClear(player, place, 0, arena) ? place : null;
}

/** The enemy a fire director has marked for the arm in `slot`: the last that any other arm has hit. */
export function markFor(world: World, slot: GearSlot | null, stats: MechStats): Enemy | null {
  const director = headAs(stats, 'director');
  if (!director) return null;
  const { player, enemies, tick, tuning } = world;
  let best: Enemy | null = null;
  let latest = tick - stepsIn(director.markMs);
  for (const from of GEAR_SLOTS) {
    const mark = player.gear.hits[from];
    if (!mark || from === slot || mark.tick < latest) continue;
    const enemy = markedOne(enemies, mark.id);
    if (!enemy || !isTarget(enemy, tuning.enemies)) continue;
    best = enemy;
    latest = mark.tick;
  }
  return best;
}

/** Where a fire director sends an arm's shots. A shell is thrown ahead of an enemy that moves. */
function directed(world: World, slot: GearSlot, gun: GunSettings, stats: MechStats): Aimed | null {
  const director = headAs(stats, 'director');
  if (!director || !serves(director, gun)) return null;
  const enemy = markFor(world, slot, stats);
  if (!enemy) return null;
  const lob = world.content.patterns.get(gun.patternId ?? '')?.lob;
  const steps = lob ? stepsIn(lob.flightMs) : 0;
  return {
    x: enemy.x + (enemy.x - enemy.prevX) * steps,
    y: enemy.y + (enemy.y - enemy.prevY) * steps,
    ...{ id: hurtId(enemy), points: lob !== undefined },
  };
}
