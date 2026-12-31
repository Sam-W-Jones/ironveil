import type { Point } from '../data/schemas';
import { dropAttack } from './attacks';
import { bodyFits, settleBody } from './body';
import type { MechStats } from './build';
import { isTarget, type Enemy } from './enemy';
import { isAnchored } from './enemyShove';
import { stepPulse, type Pulse } from './pulse';
import { relieve, stepCover } from './relief';
import { GEAR_SLOTS, type GearSlot, type PerSlot } from './slots';
import { stepsIn } from './time';
import type { World } from './world';

/**
 * Changing places (Phase 12: a back part's `exchange`): Q puts you where the
 * enemy you point at is, and it where you were. It loses its attack and stands
 * there for a moment, and nothing can hit you for one. A boss, a pair and one
 * that never leaves its place stay where they are: then you come out on the
 * far side of it, as far off as you were. With no enemy near the aim point, or
 * no room, nothing happens and nothing is used up. One that relieves you
 * changes you over with your own mech across the room: see relief.ts.
 */
export interface ExchangeSettings {
  readonly reachPx: number;
  readonly graceMs: number;
  readonly stunMs: number;
  readonly cooldownMs: number;
  readonly relief?: { readonly coverMs: number };
}

/** The enemy you point at: the one whose edge is nearest the aim point, within reach of it. */
export function pointedAt({ enemies, tuning }: World, aimAt: Point, reach: number): Enemy | null {
  let nearest: Enemy | null = null;
  let best = reach;
  for (const enemy of enemies) {
    if (!isTarget(enemy, tuning.enemies)) continue;
    const gap = Math.hypot(enemy.x - aimAt.x, enemy.y - aimAt.y) - enemy.def.radius;
    if (gap > best || (gap === best && nearest)) continue;
    nearest = enemy;
    best = gap;
  }
  return nearest;
}

/** Runs every part of the kind for one step. Returns whether you changed places in it. */
export function stepExchanges(
  world: World,
  stats: MechStats,
  pressed: boolean,
  aimAt: Point | null,
): boolean {
  const { player, tally } = world;
  const { left } = player.strange;
  if (left) left.age += 1;
  stepCover(player);
  let done = false;
  for (const slot of GEAR_SLOTS) {
    const settings = stats.backs[slot].exchange;
    const pulse = player.strange.exchanges[slot];
    const from = { x: player.x, y: player.y };
    const over = settings?.relief && player.strange.doubles.at(0);
    if (over) {
      const free = pressed && !done && isReady(pulse, settings);
      const you = { x: over.x, y: over.y };
      const goes = free && bodyFits(you, stats.player.bodyRadius, world.arena);
      if (!stepPulse(pulse, goes, settings)) continue;
      done = true;
      stand(player, you);
      relieve(world, stats, settings.relief!);
      player.strange.left = { ...from, age: 0 };
      tally.strange.exchanges += 1;
      continue;
    }
    const enemy = pressed && settings && aimAt ? pointedAt(world, aimAt, settings.reachPx) : null;
    // Asked for before the pulse is used, so that one with nowhere to go costs nothing. One in a step is enough.
    const way = enemy && !done && isReady(pulse, settings) ? wayFor(world, stats, enemy) : null;
    if (!stepPulse(pulse, way !== null, settings) || !way || !enemy || !settings) continue;
    done = true;
    stand(player, way.you);
    if (way.it) {
      stand(enemy, way.it);
      dropAttack(enemy);
      enemy.stun = Math.ceil(stepsIn(settings.stunMs));
    }
    player.strange.left = { ...from, age: 0 };
    tally.strange.exchanges += 1;
  }
  return done;
}

const isReady = ({ age }: Pulse, settings: ExchangeSettings | null): boolean =>
  settings !== null && (age === null || age + 1 >= stepsIn(settings.cooldownMs));

/** Where each of you would stand, or null when there is no room. `it` is null for one that stays. */
function wayFor(
  { player, arena }: World,
  stats: MechStats,
  enemy: Enemy,
): { you: Point; it: Point | null } | null {
  const { bodyRadius } = stats.player;
  if (isAnchored(enemy)) {
    const you = { x: 2 * enemy.x - player.x, y: 2 * enemy.y - player.y };
    settleBody(you, bodyRadius, arena);
    return bodyFits(you, bodyRadius, arena) ? { you, it: null } : null;
  }
  const you = { x: enemy.x, y: enemy.y };
  settleBody(you, bodyRadius, arena);
  const it = { x: player.x, y: player.y };
  if (!enemy.def.flies) settleBody(it, enemy.def.radius, arena);
  const fits = bodyFits(you, bodyRadius, arena);
  return fits && (enemy.def.flies || bodyFits(it, enemy.def.radius, arena)) ? { you, it } : null;
}

/** Puts one down somewhere, with no way between for a bullet to meet. */
function stand(body: { x: number; y: number; prevX: number; prevY: number }, at: Point): void {
  body.x = body.prevX = at.x;
  body.y = body.prevY = at.y;
}

/** Whether you have just changed places, so that nothing hits you yet. */
export const isExchangeGrace = (
  exchanges: PerSlot<Pulse>,
  settings: PerSlot<{ readonly exchange: ExchangeSettings | null }>,
): boolean =>
  GEAR_SLOTS.some((slot: GearSlot) => {
    const { exchange } = settings[slot];
    const { age } = exchanges[slot];
    return exchange !== null && age !== null && age < stepsIn(exchange.graceMs);
  });
