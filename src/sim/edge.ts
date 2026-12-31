import type { MechStats } from './build';
import { setMaker } from './bullets';
import { flare } from './gear';
import { hitScale } from './hitScale';
import { fireVolley } from './patterns';
import { GEAR_SLOTS, type GearSlot, type PerSlot } from './slots';
import type { Sweep, SweepSettings } from './sweep';
import type { GunSettings } from './weapon';
import type { World } from './world';

/**
 * Long edge: a charged arm's charge goes into the blade. The blade waits while
 * it charges, and strikes when it is let go, harder and farther by how full it
 * was. A full charge leaves the blade as a wave.
 */

/** The slot of a gun that charges, or undefined with none. An arm that draws back to strike keeps its own. */
export const chargedArm = (guns: PerSlot<GunSettings | null>): GearSlot | undefined =>
  GEAR_SLOTS.find((slot) => guns[slot]?.patternId !== undefined && guns[slot].charge !== null);

/** Gives a charged arm's shot to the blade it is coupled with. */
export function chargeEdge({ guns }: MechStats, shots: Record<GearSlot, number>): void {
  const blade = GEAR_SLOTS.find((slot) => guns[slot]?.edge !== undefined);
  const from = chargedArm(guns);
  if (blade === undefined || from === undefined) return;
  shots[blade] = shots[from];
  shots[from] = 0;
}

/** Puts a charge in the sweep that has just begun, and lets the wave go from a full one. */
export function loosenEdge(world: World, slot: GearSlot, stats: MechStats, share: number): void {
  const { guns } = stats;
  const { player, content, playerBullets, arena, rng } = world;
  const edge = guns[slot]?.edge;
  const { sweep } = player.weapon.guns[slot];
  // With the charged arm offline, the blade is only a blade.
  if (!edge || chargedArm(guns) === undefined) return;
  sweep.charge = share;
  flare(world, 'edge', player, share, sweep.angle);
  const wave = content.patterns.get(edge.patternId);
  if (share < 1 || !wave) return;
  const { x, y } = player;
  const hard = hitScale(player, stats);
  const muzzle = { x, y, facing: sweep.angle, reach: WAVE_START, target: null, hard };
  setMaker(playerBullets, 'wave');
  fireVolley(wave, 0, wave.damage, muzzle, playerBullets, arena, rng, null);
  setMaker(playerBullets, null);
}

/** The wave begins this far ahead of the mech. */
const WAVE_START = 40;

/** How far a sweep reaches and what it does, with whatever charge is in it. */
export function sweepNow(
  sweep: Sweep,
  settings: SweepSettings,
  gun: GunSettings,
  guns: PerSlot<GunSettings | null>,
): Pick<SweepSettings, 'radius' | 'damage'> {
  const { radius, damage } = settings;
  const from = chargedArm(guns);
  if (!gun.edge || sweep.charge <= 0 || from === undefined) return { radius, damage };
  return {
    radius: radius * (1 + (gun.edge.reach - 1) * sweep.charge),
    damage: damage + Math.round((guns[from]?.charge?.fullDamage ?? 0) * sweep.charge),
  };
}
