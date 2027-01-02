import type { Point } from '../data/schemas';
import { aimTargets } from './aiming';
import { stepBanks } from './bank';
import type { MechStats } from './build';
import { flyDrones } from './drones';
import { throwEdge } from './edge';
import { fireRateScale } from './frameRates';
import { fireGun, leaves, type Order } from './gunfire';
import { startBlow } from './hands';
import { greeted } from './greet';
import { hitScale } from './hitScale';
import { kickBack } from './kick';
import { startMelee } from './melee';
import { dashNow } from './onDash';
import { throwSink } from './sinks';
import { perSlot } from './slots';
import { startSweep } from './sweep';
import { stepsIn } from './time';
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
 * allows it, and every volley due from any arm's pattern, from the tip of that
 * arm's barrel: see gunfire.ts. A blade begins its sweep instead, and the other
 * arms that are no guns what they do. Returns how many volleys, sweeps and blows
 * there were.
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
  const targets = aimTargets(world, stats);
  const found = perSlot((slot) => targets[slot] !== null);
  const dash = dashNow(player.dash);
  const scale = fireRateScale(world, stats);
  // Before the triggers are pulled, so that a shot's own heat does not harden it.
  const hard = hitScale(player, stats);
  const { pressMs } = world.tuning.arms;
  const waited = perSlot((slot) => weapon.guns[slot].reload);
  const shots = pullTriggers(weapon, trigger, stats.guns, stats.heat, found, dash, scale, pressMs);
  let fired = 0;
  for (const slot of ARM_SLOTS) {
    const settings = stats.guns[slot];
    const gun = weapon.guns[slot];
    // An arm emptied part way through a pattern stops firing it, as does one
    // whose gun has been changed for a blade or a shield.
    if (settings?.patternId === undefined) gun.emitter.pattern = null;
    if (!settings) continue;
    const order = { shot: shots[slot], trigger, aimAt, target: targets[slot], hard };
    let count = 0;
    if (settings.patternId !== undefined) {
      count = fireGun(world, slot, settings, order, stats);
    } else if (order.shot) {
      const { x, y, aim } = player;
      const at = targets[slot];
      const angle = at?.points ? Math.atan2(at.y - y, at.x - x) : aim;
      if (!setOff(world, slot, settings, order, angle)) continue;
      gun.shotAngle = angle;
      kickBack(world, angle, settings.kick ?? 0);
      count = 1;
      const from = settings.edge ? throwEdge(world, slot, stats, hard, scale) : null;
      if (from) {
        // The gun whose shot it was has fired, for all that it shows and sounds.
        Object.assign(weapon.guns[from], { sinceShot: 0, shotAngle: angle });
        if (perArm) perArm[from] += 1;
      }
    }
    if (count === 0) continue;
    gun.sinceShot = 0;
    greeted(world, slot, settings);
    fired += count;
    if (perArm) perArm[slot] += count;
  }
  stepBanks(world, stats, targets);
  for (const slot of ARM_SLOTS) {
    const ready = stats.guns[slot]?.ready;
    const from = ready && stepsIn(ready.aheadMs);
    if (from !== undefined && waited[slot] > from && weapon.guns[slot].reload <= from) {
      world.tally.armsReady[slot] += 1;
    }
  }
  return fired;
}

/** Sets off an arm that is no gun. Returns whether there is anything to set off. */
function setOff(
  world: World,
  slot: ArmSlot,
  settings: GunSettings,
  { aimAt, target, hard }: Order,
  angle: number,
): boolean {
  const { player, tally } = world;
  const gun = player.weapon.guns[slot];
  if (settings.sweep) {
    startSweep(gun.sweep, angle);
    tally.sweeps += 1;
    return true;
  }
  if (settings.hand) {
    startBlow(player.strange.hands[slot]);
    tally.sweeps += 1;
    return true;
  }
  if (settings.sink) {
    // A fire director has it thrown at what it has marked, as any shell.
    const muzzle = leaves(world, player, slot, settings, { target: null, aimAt: target ?? aimAt });
    throwSink(world, muzzle, settings.sink, hard, slot);
    return true;
  }
  return startMelee(world, settings, gun, angle);
}
