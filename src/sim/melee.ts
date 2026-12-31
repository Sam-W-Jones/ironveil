import type { Point } from '../data/schemas';
import { strikeAims } from './aiming';
import { createBall, dropBall, stepBall, type Ball } from './ball';
import type { MechStats } from './build';
import { settleSlams } from './enemyShove';
import { createHook, dropHook, startHook, stepHook, type Hook } from './hook';
import { createMaul, dropMaul, stepMaul, type Maul } from './maul';
import { createPile, startPile, stepPile, type Pile } from './pile';
import type { Player } from './player';
import { landRush, stepRush } from './rush';
import { createSaw, dropSaw, stepSaw, type Saw } from './saw';
import { GEAR_SLOTS, type GearSlot } from './slots';
import type { Gun, GunSettings } from './weapon';
import type { World } from './world';

/**
 * The melee arms of Phase 12, each in a file of its own, and the rush that
 * goes with them. weapon.ts runs their triggers as it does any arm's; what
 * they do to the enemies comes here, with the blades, in abilities.ts.
 */

/** What one arm's weight, saw, blow, hook or maul is doing. Those its part has no use for stay at rest. */
export interface MeleeState {
  readonly ball: Ball;
  readonly saw: Saw;
  readonly pile: Pile;
  readonly hook: Hook;
  readonly maul: Maul;
}

export const createMelee = (): MeleeState => ({
  ...{ ball: createBall(), saw: createSaw(), pile: createPile() },
  ...{ hook: createHook(), maul: createMaul() },
});

/** Puts every one of them back on its arm, and stops whatever was carrying the mech, as when a room is left. */
export function restMelee(player: Player): void {
  player.haul = null;
  for (const slot of GEAR_SLOTS) {
    const gun = player.weapon.guns[slot];
    restGun(gun);
    gun.pile.extra = 0;
  }
}

function restGun({ ball, saw, hook, maul }: Gun): void {
  if (ball.wind > 0) dropBall(ball);
  dropSaw(saw);
  if (hook.phase !== null) dropHook(hook);
  dropMaul(maul);
}

/** The trigger has set one of them off, with this much of its full force. Returns whether the arm has such a one. */
export function startMelee(
  world: World,
  arm: GunSettings,
  gun: Gun,
  angle: number,
  share: number,
): boolean {
  if (arm.pile) startPile(gun.pile, angle, share);
  else if (arm.hook) startHook(world, gun.hook, arm.hook, angle);
  else if (arm.maul) gun.maul.raised = 0;
  else return false;
  return true;
}

/** Whether an arm is still at something that keeps it from being set off again. */
export const isMeleeBusy = ({ hook, maul }: Gun): boolean =>
  hook.phase !== null || maul.raised !== null;

/** Runs them all for one step, and what they have thrown against the walls. */
export function stepMelee(
  world: World,
  ability: boolean,
  up: boolean,
  aimAt: Point | null,
  stats: MechStats,
): void {
  const { player } = world;
  if (!up) restMelee(player);
  else landRush(world, stats);
  const aims = strikeAims(world, stats, aimAt);
  for (const slot of GEAR_SLOTS) {
    stepRush(world, slot, ability && up, aimAt, stats);
    if (up) stepArm(world, slot, aims[slot], stats);
  }
  settleSlams(world);
  // Whoever began it has seen how it ended.
  if (player.haul?.ended) player.haul = null;
}

function stepArm(world: World, slot: GearSlot, aimAt: Point | null, stats: MechStats): void {
  const arm = stats.guns[slot];
  const gun = world.player.weapon.guns[slot];
  if (arm?.ball) stepBall(world, slot, arm, arm.ball, aimAt, stats);
  else if (arm?.saw) stepSaw(world, slot, arm, arm.saw, stats);
  else if (arm?.pile) stepPile(world, slot, arm, arm.pile, stats);
  else if (arm?.hook) stepHook(world, slot, arm, arm.hook, stats);
  else if (arm?.maul) stepMaul(world, slot, arm, arm.maul, aimAt, stats);
  // A part taken out in the middle of it leaves nothing behind.
  else restGun(gun);
}
