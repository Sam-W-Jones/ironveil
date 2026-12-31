import type { Point } from '../data/schemas';
import type { MechStats } from './build';
import { flyDrones } from './drones';
import { fireRateScale } from './frameRates';
import { fireGun, targetOf, type Order } from './gunfire';
import { startBlow } from './hands';
import { hitScale } from './hitScale';
import { kickBack } from './kick';
import { startMelee } from './melee';
import { armMuzzle } from './mounts';
import { dashNow } from './onDash';
import { throwSink } from './sinks';
import { perSlot } from './slots';
import { startSweep } from './sweep';
import { ARM_SLOTS, pullTriggers, type ArmSlot, type GunSettings } from './weapon';
import type { World } from './world';

/**
 * The arms (plan, Phase 2): all fire from the left button, each from its own
 * place on the mech, through the one pattern runner. Each arm's shots head for
 * the aim point, so the streams meet where you point.
 */

export { armMount, armMuzzle, type ArmPlaces } from './mounts';

/**
 * Runs every arm for one step: fires a shot from each arm whose trigger
 * allows it, a charged one with its charge's damage, and every volley due
 * from any arm's pattern, from the tip of that arm's barrel: see gunfire.ts. A
 * blade begins its sweep instead, and the other arms that are no guns what
 * they do. Returns how many volleys, sweeps and blows there were.
 */
export function fireArms(
  world: World,
  trigger: boolean,
  aimAt: Point | null,
  stats: MechStats,
  perArm?: Record<ArmSlot, number>,
): number {
  const { player } = world;
  const { weapon } = player;
  flyDrones(world, aimAt, stats);
  const targets = perSlot((slot) => targetOf(world, slot, stats.guns[slot]));
  const found = perSlot((slot) => targets[slot] !== null);
  const dash = dashNow(player.dash, stats.dash);
  const scale = fireRateScale(world, stats);
  // Before the triggers are pulled, so that a shot's own heat does not harden it.
  const hard = hitScale(player, stats);
  const shots = pullTriggers(weapon, trigger, stats.guns, stats.heat, found, dash, scale);
  let fired = 0;
  for (const slot of ARM_SLOTS) {
    const settings = stats.guns[slot];
    const gun = weapon.guns[slot];
    // An arm emptied part way through a pattern stops firing it, as does one
    // whose gun has been changed for a blade or a shield.
    if (settings?.patternId === undefined) gun.emitter.pattern = null;
    if (!settings) continue;
    const charge = shots[slot];
    let count = 0;
    if (settings.patternId !== undefined) {
      const order = { charge, trigger, aimAt, target: targets[slot], hard };
      count = fireGun(world, slot, settings, order, stats);
    } else if (charge > 0 && setOff(world, slot, settings, { charge, aimAt, hard })) {
      gun.shotAngle = player.aim;
      kickBack(world, player.aim, (settings.kick ?? 0) * charge);
      count = 1;
    }
    if (count === 0) continue;
    gun.sinceShot = 0;
    fired += count;
    if (perArm) perArm[slot] += count;
  }
  return fired;
}

/** Sets off an arm that is no gun, with this much of its full force. Returns whether there is anything to set off. */
function setOff(
  world: World,
  slot: ArmSlot,
  settings: GunSettings,
  { charge, aimAt, hard }: Pick<Order, 'charge' | 'aimAt' | 'hard'>,
): boolean {
  const { player, tuning, tally } = world;
  const gun = player.weapon.guns[slot];
  if (settings.sweep) {
    startSweep(gun.sweep, player.aim);
    tally.sweeps += 1;
    return true;
  }
  if (settings.hand) {
    startBlow(player.strange.hands[slot]);
    tally.sweeps += 1;
    return true;
  }
  if (settings.sink) {
    const muzzle = armMuzzle(player, slot, aimAt, settings, tuning.arms);
    throwSink(world, muzzle, settings.sink, hard);
    return true;
  }
  return startMelee(world, settings, gun, player.aim, charge);
}
