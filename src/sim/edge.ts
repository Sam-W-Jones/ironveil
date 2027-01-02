import type { MechStats } from './build';
import { setMaker } from './bullets';
import { flare } from './gear';
import { addShotHeat, isOverheated } from './heat';
import { fireVolley } from './patterns';
import { damageOf, shotOf, wideOf } from './shots';
import { GEAR_SLOTS, type GearSlot, type PerSlot } from './slots';
import type { Sweep, SweepSettings } from './sweep';
import { beatOf, type GunSettings } from './weapon';
import type { World } from './world';

/**
 * Long edge: a gun's shots go off the edge of the blade. One trigger works both,
 * so the gun would nearly always have fired a moment before the next cut: while
 * the blade is at work the gun holds its shot for it, and each cut that finds one
 * ready throws it as a wave. A blade that strikes by itself leaves the gun its own
 * trigger as well.
 */

/** The slot of the gun whose shots go off a blade, while there is a blade for them. */
export const edgedArm = (guns: PerSlot<GunSettings | null>): GearSlot | undefined =>
  GEAR_SLOTS.some((slot) => guns[slot]?.edge)
    ? GEAR_SLOTS.find((slot) => guns[slot]?.edged && guns[slot].patternId !== undefined)
    : undefined;

/** Whether the gun waits for the cut in this step, since the blade goes by the same trigger. */
export const waitsForCut = (guns: PerSlot<GunSettings | null>): boolean =>
  GEAR_SLOTS.some((slot) => {
    const blade = guns[slot];
    return blade?.edge !== undefined && !blade.auto && !blade.now?.rests;
  });

/**
 * A cut has begun in `slot`: throws the gun's shot off it, if one is ready, for
 * that shot's heat. Returns the slot of the gun, or null when none went.
 */
export function throwEdge(
  world: World,
  slot: GearSlot,
  stats: MechStats,
  hard: number,
  scale: number,
): GearSlot | null {
  const { guns } = stats;
  const { player, content, playerBullets, arena, rng } = world;
  const edge = guns[slot]?.edge;
  const from = edgedArm(guns);
  const wave = content.patterns.get(edge?.patternId ?? '');
  const arm = from && guns[from];
  // With the gun offline the blade is only a blade.
  if (!edge || !wave || !from || !arm || isOverheated(player.weapon.heat)) return null;
  const gun = player.weapon.guns[from];
  if (gun.reload > 0) return null;
  gun.reload = waitsForCut(guns)
    ? cutsBetween(beatOf(arm, gun, scale), beatOf(guns[slot]!, player.weapon.guns[slot], scale))
    : beatOf(arm, gun, scale);
  const { sweep } = player.weapon.guns[slot];
  const own = shotOf(world, gun, arm, stats, null);
  const wide = Math.sqrt(wideOf(gun, arm));
  gun.wide = false;
  sweep.waved = true;
  addShotHeat(player.weapon.heat, arm.heatPerShot, stats.heat);
  flare(world, 'edge', player, 1, sweep.angle);
  const { x, y } = player;
  const muzzle = { x, y, facing: sweep.angle, reach: WAVE_START, target: null, hard };
  const damage = damageOf(world, arm, stats, own.damage) * own.bulletsPerVolley * edge.times;
  // A shot that ends where it strikes ends the wave there too.
  const ends = own.burst === undefined ? {} : { burst: own.burst, burstOnHit: true, pierce: 0 };
  const thrown = { ...wave, ...ends, bulletRadius: wave.bulletRadius * wide };
  setMaker(playerBullets, 'wave');
  fireVolley(thrown, 0, damage, muzzle, playerBullets, arena, rng, null);
  setMaker(playerBullets, null);
  return from;
}

/**
 * Steps until the gun has a shot for a cut again, when it waits for one: its own
 * beat, and on to the cut after that, as a held trigger makes them. Or clicking
 * at the gun's own pace would find it ready for more cuts than holding does. A
 * step less, as no cut falls on a part of one.
 */
const cutsBetween = (own: number, cut: number): number => Math.ceil(own / cut - 0.01) * cut - 1;

/** The wave begins this far ahead of the mech. */
const WAVE_START = 40;

/** How far a sweep reaches: farther for one that threw a wave. */
export const sweepReach = (
  sweep: Sweep,
  { radius }: SweepSettings,
  { edge }: GunSettings,
): number => (edge && sweep.waved ? radius * edge.reach : radius);
