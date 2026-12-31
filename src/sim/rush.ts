import type { Point } from '../data/schemas';
import { noteBlow } from './blows';
import type { MechStats } from './build';
import { isDead, isTarget, type Enemy } from './enemy';
import { landAt } from './hands';
import { enemyBy, farSide, isHauled, startHaul } from './haul';
import { bringDown } from './maul';
import { meleeHit } from './meleeHit';
import { hurtId } from './pair';
import { startPile } from './pile';
import { pulseCharge, stepPulse, type Pulse, type PulseSettings } from './pulse';
import { isClear } from './sight';
import { GEAR_SLOTS, type GearSlot } from './slots';
import { startSweep } from './sweep';
import { stepsIn } from './time';
import type { World } from './world';

/**
 * The rush (plan, Phase 12: the Rush pack): Q throws the mech at the enemy you
 * point at. Nothing hurts it on the way, nor for a moment after, and each of
 * its melee arms strikes as it arrives. With nothing to go for it does nothing
 * and uses nothing up. haul.ts does the moving.
 */
export interface RushSettings extends PulseSettings {
  /** How far off the enemy may be, to its edge. `radius` is the same, for whatever draws it. */
  readonly range: number;
  readonly speed: number;
  readonly graceMs: number;
  readonly behind: boolean;
  readonly againMs: number | null;
}

export interface Rush extends Pulse {
  /** The enemy it went for last, by its number, and the steps since it got there. Null before the first. */
  target: number | null;
  arrived: number | null;
  /** The enemy a press would send it at now, by its number. Null while it recharges, or with nothing to go for. */
  ready: number | null;
}

export const createRush = (): Rush => ({
  ...{ age: null, target: null, arrived: null, ready: null },
});

/** Whether it has only just arrived, and still keeps the mech from every hit. */
export const isRushGrace = (rush: Rush, settings: Pick<RushSettings, 'graceMs'> | null): boolean =>
  settings !== null && rush.arrived !== null && rush.arrived < stepsIn(settings.graceMs);

/** The enemy a rush would go for now: of those near the way you point and in the clear, the one nearest to where you point. */
export function rushTarget(
  world: World,
  { range }: Pick<RushSettings, 'range'>,
  aimAt: Point | null,
  stats: MechStats,
): Enemy | null {
  const { player, enemies, arena, tuning } = world;
  const widest = (tuning.melee.rushDeg * Math.PI) / 180;
  let best: Enemy | null = null;
  let least = Infinity;
  for (const enemy of enemies) {
    if (!isTarget(enemy, tuning.enemies)) continue;
    const dx = enemy.x - player.x;
    const dy = enemy.y - player.y;
    const distance = Math.hypot(dx, dy);
    if (distance - enemy.def.radius > range) continue;
    const turn = Math.atan2(dy, dx) - player.aim;
    const off = Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)));
    if (off > widest && distance > enemy.def.radius + stats.player.bodyRadius) continue;
    // Without a point it goes by the aim alone.
    const from = aimAt
      ? Math.hypot(enemy.x - aimAt.x, enemy.y - aimAt.y) - enemy.def.radius
      : distance * (1 + off * 2);
    if (from >= least || !isClear(player, enemy, stats.player.bodyRadius / 2, arena)) continue;
    best = enemy;
    least = from;
  }
  return best;
}

/** Runs the rush of the back part in one slot for one step. */
export function stepRush(
  world: World,
  slot: GearSlot,
  pressed: boolean,
  aimAt: Point | null,
  stats: MechStats,
): void {
  const { player, tally } = world;
  const { rush } = player.backs[slot];
  const settings = stats.backs[slot].rush;
  if (rush.arrived !== null) rush.arrived += 1;
  // The stage marks it, so it is looked for before the press.
  const charged = settings !== null && pulseCharge(rush, settings) >= 1;
  const target =
    charged && !isHauled(player.haul) ? rushTarget(world, settings, aimAt, stats) : null;
  rush.ready = target && hurtId(target);
  if (stepPulse(rush, pressed && target !== null, settings) && settings && target) {
    const beyond = settings.behind ? farSide(world, stats, target) : null;
    const { speed } = settings;
    const id = hurtId(target);
    startHaul(world, { by: 'rush', to: target, target: id, speed, safe: true, beyond });
    rush.target = id;
    rush.arrived = null;
    rush.ready = null;
    tally.rushes += 1;
  }
}

/** A rush that has got there, or been stopped, in this step: every melee arm strikes what it went for. */
export function landRush(world: World, stats: MechStats): void {
  const { player } = world;
  const { haul } = player;
  if (haul?.by !== 'rush' || haul.ended === null) return;
  player.haul = null;
  for (const slot of GEAR_SLOTS) {
    const { rush } = player.backs[slot];
    if (rush.target === haul.target && rush.arrived === null) rush.arrived = 0;
  }
  noteBlow(world, 'arrive', player, stats.player.bodyRadius, haul.angle);
  const enemy = enemyBy(world, haul.target);
  if (enemy && haul.ended === 'there') strikeWithAll(world, enemy, stats);
}

/** Every melee arm that works strikes an enemy beside the mech at once, whatever it was doing. */
export function strikeWithAll(world: World, enemy: Enemy, stats: MechStats): void {
  const { player, tally } = world;
  const angle = Math.atan2(enemy.y - player.y, enemy.x - player.x);
  for (const slot of GEAR_SLOTS) {
    const arm = stats.guns[slot];
    const gun = player.weapon.guns[slot];
    if (!arm?.guards) continue;
    gun.sinceShot = 0;
    gun.shotAngle = angle;
    tally.armShots[slot] += 1;
    // These two fall in the arm's own turn, later in this step.
    if (arm.sweep) {
      startSweep(gun.sweep, angle);
      tally.sweeps += 1;
    }
    if (arm.pile) {
      startPile(gun.pile, angle, 1);
      gun.charge = 0;
    }
    if (arm.maul) bringDown(world, slot, arm, arm.maul, enemy, stats);
    if (arm.ball) {
      meleeHit(world, arm, enemy, arm.ball.fullDamage, player, stats);
      // It comes out of it swinging, if the trigger is held.
      if (gun.up) gun.ball.wind = Math.ceil(stepsIn(arm.ball.upMs));
    }
    if (arm.saw) {
      meleeHit(world, arm, enemy, arm.saw.damage * arm.saw.times, null, stats);
      gun.saw.bite = stepsIn(arm.saw.upMs);
    }
    if (arm.hook) meleeHit(world, arm, enemy, arm.hook.damage, player, stats);
    if (arm.hand) landAt(world, slot, arm, enemy, stats);
  }
}

/** A rush whose enemy is destroyed soon after it arrives is ready again, for a pack that does so. `dead` are the step's. */
export function rushAgain({ player, dead, tally }: World, stats: MechStats): void {
  for (const slot of GEAR_SLOTS) {
    const { rush } = player.backs[slot];
    const againMs = stats.backs[slot].rush?.againMs ?? null;
    if (againMs === null || rush.arrived === null || rush.arrived > stepsIn(againMs)) continue;
    if (!dead.some((enemy) => isDead(enemy) && hurtId(enemy) === rush.target)) continue;
    rush.age = null;
    rush.target = null;
    tally.rushesBack += 1;
  }
}
