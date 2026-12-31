import type { MechStats } from './build';
import { isTarget, type Enemy } from './enemy';
import { harm, stopsFrom } from './enemyHits';
import type { Velocity } from './glide';
import { hitScale } from './hitScale';
import { moversMeet } from './hits';
import { hurtId } from './pair';
import type { Player } from './player';
import { STEPS_PER_SECOND, stepsIn } from './time';
import type { World } from './world';

/**
 * Legs that nothing slows but walls (Phase 12: a pair of legs' `drift`). A
 * direction held adds speed that way and none is ever lost, so to stop you
 * push the other way. A dash adds to the speed you had. The faster you go, the
 * more your shots and blows do, and at speed you hurt what you run into and
 * its touch does not hurt you.
 */
export interface DriftSettings {
  /** The most speed they gather, in pixels a second. */
  readonly topSpeed: number;
  readonly speedUpMs: number;
  readonly dashAdds: number;
  /** What your shots and blows do, as a share of their damage, at a standstill and at top speed. */
  readonly slowShare: number;
  readonly fastShare: number;
  /** Null offline: then running into an enemy is only that. */
  readonly ram: {
    readonly damage: number;
    readonly fromShare: number;
    readonly everyMs: number;
  } | null;
}

/** Adds one step of a push in the direction held, (moveX, moveY) of length 1 at most, to a velocity that keeps itself. */
export function steerDrift(
  velocity: Velocity,
  moveX: number,
  moveY: number,
  moveSpeed: number,
  { speedUpMs, topSpeed }: DriftSettings,
): void {
  const most = moveSpeed / Math.max(1, stepsIn(speedUpMs));
  velocity.vx += moveX * most;
  velocity.vy += moveY * most;
  keepUnder(velocity, topSpeed);
}

/** Sends the mech the way a dash that begins goes, as fast as it was and faster by `dashAdds`. */
export function dashDrift(
  velocity: Velocity,
  way: { readonly dirX: number; readonly dirY: number },
  { dashAdds, topSpeed }: DriftSettings,
): void {
  const speed = Math.min(topSpeed, Math.hypot(velocity.vx, velocity.vy) + dashAdds);
  velocity.vx = way.dirX * speed;
  velocity.vy = way.dirY * speed;
}

function keepUnder(velocity: Velocity, top: number): void {
  const speed = Math.hypot(velocity.vx, velocity.vy);
  if (speed <= top) return;
  velocity.vx *= top / speed;
  velocity.vy *= top / speed;
}

export type Mover = Pick<Player, 'x' | 'y' | 'prevX' | 'prevY'>;

/** How near its top speed the mech went in this step, from 0 to 1. A dash is well past it. */
export function speedShareOf({ x, y, prevX, prevY }: Mover, { topSpeed }: DriftSettings): number {
  return Math.min(1, (Math.hypot(x - prevX, y - prevY) * STEPS_PER_SECOND) / topSpeed);
}

/** What your speed multiplies your shots and blows by in this step, 1 with legs that do not drift: see hitScale.ts. */
export function speedHardness(player: Mover, { player: legs }: Pick<MechStats, 'player'>): number {
  const { drift } = legs;
  if (!drift) return 1;
  const { slowShare, fastShare } = drift;
  return slowShare + (fastShare - slowShare) * speedShareOf(player, drift);
}

/**
 * Hurts each enemy the mech runs into at speed, and by how fast it goes. A
 * plate that faces it stops it, as it would a blade. Returns how many it hurt.
 */
export function ramAtSpeed(world: World, stats: MechStats): number {
  const { player, enemies, tuning } = world;
  const { rammed } = player.strange;
  let kept = 0;
  for (const each of rammed) {
    each.left -= 1;
    if (each.left > 0) rammed[kept++] = each;
  }
  rammed.length = kept;
  const { drift, bodyRadius } = stats.player;
  if (!drift?.ram || !isFast(player, drift)) return 0;
  const from = { x: player.prevX, y: player.prevY };
  let hits = 0;
  for (const enemy of enemies) {
    if (!isTarget(enemy, tuning.enemies) || wasRunInto(player, enemy)) continue;
    if (!moversMeet(player, enemy, bodyRadius + enemy.def.radius)) continue;
    rammed.push({ id: hurtId(enemy), left: Math.ceil(stepsIn(drift.ram.everyMs)) });
    if (stopsFrom(enemy, from)) {
      enemy.sincePlateHit = 0;
      continue;
    }
    harm(enemy, drift.ram.damage * hitScale(player, stats), false, enemies);
    world.tally.strange.rams += 1;
    hits += 1;
  }
  return hits;
}

/** Whether the mech goes fast enough to hurt what it meets. */
export const isFast = (player: Mover, drift: DriftSettings): boolean =>
  drift.ram !== null && speedShareOf(player, drift) >= drift.ram.fromShare;

/** Whether an enemy has just been run into, so that its touch does nothing. */
export const wasRunInto = ({ strange }: Player, enemy: Enemy): boolean =>
  strange.rammed.some(({ id }) => id === hurtId(enemy));
