import type { MechStats } from './build';
import { setMaker } from './bullets';
import { pullEnemy } from './enemyShove';
import { isTarget } from './enemy';
import { flare } from './gear';
import { fireVolley } from './patterns';
import { GEAR_SLOTS } from './slots';
import { stepsIn } from './time';
import type { VentSettings } from './vent';
import type { World } from './world';

/** What the razor fins do besides the blast itself: the drag before it, the blades, and a hot start. */

/** Nothing is dragged nearer than this, or it would be dragged onto you. */
const HELD_OFF = 60;

/** Drags the enemies near the mech toward it, for one step. */
export function dragIn(world: World, { radius, ms }: NonNullable<VentSettings['drags']>): void {
  const { player, enemies, arena, tuning } = world;
  const most = (radius / stepsIn(ms)) * 1.5;
  for (const enemy of enemies) {
    const [dx, dy] = [player.x - enemy.x, player.y - enemy.y];
    const far = Math.hypot(dx, dy);
    const gap = far - HELD_OFF;
    if (gap <= 0 || gap > radius || !isTarget(enemy, tuning.enemies)) continue;
    const share = Math.min(most, gap) / far;
    pullEnemy(enemy, dx * share, dy * share, arena);
  }
}

/** Sends the heat out as blades, all round, by how much of it there was. */
export function flyBlades(
  world: World,
  { patternId, most }: NonNullable<VentSettings['blades']>,
  share: number,
  /** How hard the mech hit before the heat was gone: see hitScale.ts. */
  hard: number,
): void {
  const { player, content, playerBullets, arena, rng } = world;
  const pattern = content.patterns.get(patternId);
  if (!pattern) return;
  const count = Math.max(3, Math.round(most * share));
  const { x, y } = player;
  setMaker(playerBullets, 'fins');
  for (let k = 0; k < count; k++) {
    const facing = player.aim + (k / count) * 2 * Math.PI;
    const muzzle = { x, y, facing, reach: 18, target: null, hard };
    fireVolley(pattern, 0, pattern.damage, muzzle, playerBullets, arena, rng, null);
  }
  setMaker(playerBullets, null);
  flare(world, 'blades', player, share, player.aim);
}

/** Hot start: the heat let out brings an arm that spins up to its full speed. */
export function startHot(world: World, { guns }: MechStats): void {
  for (const slot of GEAR_SLOTS) {
    if (!guns[slot]?.spinsOnVent) continue;
    world.player.weapon.guns[slot].spin = 1;
    flare(world, 'hotStart', world.player);
  }
}
