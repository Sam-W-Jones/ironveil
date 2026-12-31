import {
  addShotHeat,
  createHeat,
  isOverheated,
  stepHeat,
  type Heat,
  type HeatSettings,
} from './heat';
import { createEmitter, isFiring, type Emitter } from './patterns';
import type { ChargeSettings, GunSettings } from './gunSettings';
import { createMelee, isMeleeBusy, type MeleeState } from './melee';
import { NO_DASH, type DashNow } from './onDash';
import { climbed, rampRate } from './ramp';
import { createSweep, type Sweep } from './sweep';
import { GEAR_SLOTS, perSlot, type GearSlot, type PerSlot, type SlotName } from './slots';
import { stepsIn } from './time';

/** The slots an arm may be in, its own two first, left before right. All fire from the left button. */
export { GEAR_SLOTS as ARM_SLOTS, type GearSlot as ArmSlot, type PerSlot as PerArm };
export type { ChargeSettings, GunNow, GunSettings, SpinSettings } from './gunSettings';

/** One arm's trigger: when it may fire next, and the emitter its shots fire through. */
export interface Gun extends MeleeState {
  /**
   * Steps until the arm may fire again. While the trigger stays held it
   * keeps any fraction of a step left over, so 8 shots a second (one per 7.5
   * steps) come 8 and 7 steps apart in turn and average exactly 8.
   */
  reload: number;
  /** A charged arm's charge: steps the trigger has been held for it. 0 while not charging. */
  charge: number;
  readonly emitter: Emitter;
  /** How fast an arm that spins up is turning, from 0 at rest to 1 at its full fire rate. */
  spin: number;
  /** How far up its ramp an arm that has one is, from 0 to 1. */
  ramp: number;
  /** Shots since the last of its other pattern, for an arm that has one every so many. */
  shots: number;
  /** Shots of its pattern so far, for a rack that throws some of them. */
  volleys: number;
  /** Whether the trigger holds up a shield, or keeps a weight swinging, a saw turning or a line taut. */
  up: boolean;
  /** A blade's last sweep. */
  readonly sweep: Sweep;
  /** Steps since its last shot, sweep or stopped bullet: 0 in the step it was. Null before the first. */
  sinceShot: number | null;
  /** The way that one went, in radians. */
  shotAngle: number;
  /** The enemies a painting arm has marked, by hurtId, oldest first: see paint.ts. */
  marks: number[];
  /** Steps until a painting arm may mark the next, once held. */
  markWait: number;
  /** Where a drone that is sent out is now, or null before it has flown: see drones.ts. */
  post: { x: number; y: number } | null;
}

/** The mech's weapons: a gun for each slot an arm may be in, and the heat they share. */
export interface Weapon {
  /** Shared by all of them: an overheat locks every one. */
  readonly heat: Heat;
  readonly guns: PerSlot<Gun>;
}

const createGun = (): Gun => ({
  reload: 0,
  charge: 0,
  emitter: createEmitter(),
  spin: 0,
  ramp: 0,
  shots: 0,
  volleys: 0,
  up: false,
  sweep: createSweep(),
  ...createMelee(),
  sinceShot: null,
  shotAngle: 0,
  marks: [],
  markWait: 0,
  post: null,
});

export function createWeapon(): Weapon {
  return { heat: createHeat(), guns: perSlot(createGun) };
}

/** Has an arm just fitted in `slot` start afresh, or it would wait out the reload of the one it replaced. */
export function freshGun({ guns }: Weapon, slot: SlotName): void {
  for (const each of GEAR_SLOTS) if (each === slot) Object.assign(guns[each], createGun());
}

const NO_TARGETS = perSlot(() => false);

/**
 * Runs every trigger and the shared heat for one step, and says which arms
 * fire a shot in it, as the shot's charge: 0 for none, 1 for a full one. The
 * caller then starts their patterns. Each arm fires while the trigger is
 * held, at its own fire rate, or a charged arm when the trigger is let go,
 * unless the heat has locked the arms or the arm is still firing its last
 * shot's pattern. An empty arm (null) never fires. A shot adds its charge's
 * share of the arm's heat per shot. An arm that aims itself goes by
 * `targets`, whether it has one, and not by the trigger. A shield is held up
 * rather than fired: it never gives a shot. `dash` is what a dash does to
 * those that go by it. `scale` is how many times as fast the core and legs
 * make every arm fire now.
 *
 * They all go by the heat as it was at the start of the step, so none comes
 * first. If their shots together reach the capacity, they all fire, and then
 * the heat locks them all.
 */
export function pullTriggers(
  weapon: Weapon,
  held: boolean,
  guns: PerSlot<GunSettings | null>,
  heat: HeatSettings,
  targets: PerSlot<boolean> = NO_TARGETS,
  dash: DashNow = NO_DASH,
  scale = 1,
): PerSlot<number> {
  stepHeat(weapon.heat, heat);
  const locked = isOverheated(weapon.heat);
  const shots = perSlot(() => 0);
  for (const slot of GEAR_SLOTS) {
    const wanted = wantsToFire(weapon.guns[slot], guns[slot], held, targets[slot]);
    shots[slot] = pullTrigger(weapon.guns[slot], wanted, locked, guns[slot], dash, scale);
  }
  for (const slot of GEAR_SLOTS) {
    const settings = guns[slot];
    if (shots[slot] === 0 || !settings) continue;
    addShotHeat(weapon.heat, settings.heatPerShot * shots[slot], heat, !settings.auto);
  }
  return shots;
}

/** Whether an arm's trigger is held, by you or by itself. */
function wantsToFire(
  gun: Gun,
  settings: GunSettings | null,
  held: boolean,
  sees: boolean,
): boolean {
  // A painting arm marks while the trigger is held and fires when it is let go: see paint.ts.
  if (!settings || settings.now?.rests || settings.paint) return false;
  const { now, auto, charge } = settings;
  if (!now?.fires && !auto) return held;
  // One that charges has to be let go to fire, so it is held until it is full.
  return (now?.fires || sees) && (!charge || chargeShare(gun, settings) < 1);
}

/** Drops every arm's charge without firing it, as when the mech goes down. */
export function dropCharges({ guns }: Weapon): void {
  for (const slot of GEAR_SLOTS) guns[slot].charge = 0;
}

/** How charged each arm is, from 0 to 1. */
export const chargeShares = (weapon: Weapon, guns: PerSlot<GunSettings | null>): PerSlot<number> =>
  perSlot((slot) => chargeShare(weapon.guns[slot], guns[slot]));

/** How charged an arm is, from 0 to 1. Always 0 for an arm that does not charge. */
export function chargeShare(gun: Gun, settings: GunSettings | null): number {
  const charge = settings?.charge;
  return charge ? Math.min(1, gun.charge / stepsIn(charge.fullMs)) : 0;
}

/**
 * The damage of each bullet of a shot with this charge: a charged arm's
 * share of its full damage, at least 1, or the pattern's own otherwise.
 */
export function shotDamage(settings: GunSettings, patternDamage: number, share: number): number {
  const { charge, now } = settings;
  const plain = now?.damage ?? patternDamage;
  return charge ? Math.max(1, Math.round(charge.fullDamage * share)) : plain;
}

/** Whether the trigger is held to keep an arm at something, and not to fire it. */
const isNeverFired = ({ shield, ball, saw }: GunSettings): boolean =>
  shield !== undefined || ball !== undefined || saw !== undefined;

/** The same, or it is fired and then held, as a hook is. */
export const isHeldUp = (arm: GunSettings): boolean => isNeverFired(arm) || arm.hook !== undefined;

/** One arm's trigger for one step. Returns the shot's charge: 0 if it does not fire. */
function pullTrigger(
  gun: Gun,
  held: boolean,
  locked: boolean,
  settings: GunSettings | null,
  dash: DashNow,
  scale: number,
): number {
  if (settings?.now?.runsOn) locked = false;
  if (gun.sinceShot !== null) gun.sinceShot += 1;
  if (gun.sweep.age !== null) gun.sweep.age += 1;
  gun.up = held && !locked && settings !== null && isHeldUp(settings);
  gun.spin = settings?.spin ? climbed(gun.spin, held && !locked, settings.spin) : 0;
  gun.ramp = settings?.ramp ? climbed(gun.ramp, held && !locked, settings.ramp) : 0;
  const busy = isFiring(gun.emitter) || isMeleeBusy(gun);
  const free = settings !== null && !isNeverFired(settings) && !locked && !busy;
  if (settings?.charge) {
    const filled = settings.onDash === 'charge' && dash.lasts;
    return pullCharged(gun, held, free, settings, settings.charge, filled, scale);
  }
  gun.charge = 0;
  const dashed = settings?.onDash === 'fire' && dash.begins;
  const fires = free && (dashed || (held && gun.reload <= 0));
  if (fires) {
    const rate = settings.now?.beat ?? rateNow(settings, gun);
    gun.reload += stepsIn(1000 / (rate * scale));
  }
  gun.reload -= 1;
  // A shot due part way through a step fires late, and the next one comes
  // that much sooner. Once the arm stops firing it simply waits, ready.
  if (!held || !free) gun.reload = Math.max(0, gun.reload);
  return fires ? 1 : 0;
}

/** How many shots a second an arm fires with its spin and its ramp as far up as they are. */
export const rateNow = (
  settings: GunSettings,
  { spin, ramp }: Pick<Gun, 'spin' | 'ramp'>,
): number => fireRateNow(settings, spin) * rampRate(settings.ramp, ramp);

/** An arm's fire rate with this much spin, from 0 to 1. One that does not spin up always has its full rate. */
export function fireRateNow({ fireRate, spin }: GunSettings, share: number): number {
  return spin ? fireRate * (spin.startShare + (1 - spin.startShare) * share) : fireRate;
}

/**
 * A charged arm's trigger for one step. Holding it charges the arm once it
 * is ready to fire; letting go fires, if it was held for at least minMs.
 * One that is `filled` has its full charge at once, and one that can only be
 * held for so long goes off by itself then. An overheat drops it.
 */
function pullCharged(
  gun: Gun,
  held: boolean,
  free: boolean,
  settings: GunSettings,
  charge: ChargeSettings,
  filled: boolean,
  scale: number,
): number {
  const ready = free && gun.reload <= 0;
  let share = 0;
  const { holdMs } = charge;
  const spent = holdMs !== undefined && gun.charge >= stepsIn(charge.fullMs + holdMs);
  if (held && ready && !spent) {
    gun.charge = filled ? Math.max(gun.charge, Math.ceil(stepsIn(charge.fullMs))) : gun.charge + 1;
  } else {
    if ((!held || spent) && ready && gun.charge > 0 && gun.charge >= stepsIn(charge.minMs)) {
      share = chargeShare(gun, settings);
      gun.reload += stepsIn(1000 / (settings.fireRate * scale));
    }
    gun.charge = 0;
  }
  gun.reload = Math.max(0, gun.reload - 1);
  return share;
}
