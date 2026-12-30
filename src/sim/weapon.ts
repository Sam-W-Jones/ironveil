import type { Family } from '../data/families';
import {
  addShotHeat,
  createHeat,
  isOverheated,
  stepHeat,
  type Heat,
  type HeatSettings,
} from './heat';
import { createEmitter, isFiring, type Emitter } from './patterns';
import type { EveryNth } from './everyNth';
import { NO_DASH, type DashNow, type OnDash } from './onDash';
import { climbed, rampRate, type RampSettings } from './ramp';
import type { ShieldSettings } from './shield';
import { createSweep, type Sweep, type SweepSettings } from './sweep';
import { GEAR_SLOTS, perSlot, type GearSlot, type PerSlot } from './slots';
import { stepsIn } from './time';

/** The slots an arm may be in, its own two first, left before right. All fire from the left button. */
export { GEAR_SLOTS as ARM_SLOTS, type GearSlot as ArmSlot, type PerSlot as PerArm };

/** How a charged arm charges: see ArmPartSchema in armSchemas.ts. */
export interface ChargeSettings {
  readonly fullMs: number;
  readonly minMs: number;
  readonly fullDamage: number;
}

/** How a gun that spins up does it: its fire rate climbs from a share of the full one. */
export interface SpinSettings {
  /** How long the trigger must be held for the full rate. */
  readonly upMs: number;
  /** How long it takes to come to rest again. */
  readonly downMs: number;
  /** The share of its fire rate it has at rest. */
  readonly startShare: number;
}

/** An arm's gun, or its blade or shield, from its part (see gunOf in partStats.ts). */
export interface GunSettings {
  /** The pattern each shot fires, from patterns.json. Left out for a blade and a shield. */
  readonly patternId?: string;
  /** Shots, or sweeps, a second while the trigger is held: a charged arm's most. */
  readonly fireRate: number;
  /** Heat each shot or sweep adds: a charged arm's at full charge. */
  readonly heatPerShot: number;
  /** How far out from the arm's mount its shots start. */
  readonly barrelLength: number;
  /** Null for an arm that fires while the trigger is held. */
  readonly charge: ChargeSettings | null;
  /** Whether each shot is a single bullet of the pattern, as an offline arm's are. */
  readonly single: boolean;
  /** Left out for an arm that has its full fire rate at once. */
  readonly spin?: SpinSettings;
  /** For an arm that aims and fires by itself: how far it can see. */
  readonly auto?: { readonly range: number };
  /** For an arm whose volleys are fired again: how long after. See echoes.ts. */
  readonly echoMs?: number;
  /** For a blade: what each sweep does. */
  readonly sweep?: SweepSettings;
  /** For a shield: what it stops. */
  readonly shield?: ShieldSettings;
  /** How far each shot or sweep throws the mech back, in pixels: see kick.ts. */
  readonly kick?: number;
  /** For an arm that fires another pattern every so many shots: see everyNth.ts. */
  readonly every?: EveryNth;
  /** For an arm that fires faster as it goes on: see ramp.ts. */
  readonly ramp?: RampSettings;
  /** For an arm that does something as you dash: see onDash.ts. */
  readonly onDash?: OnDash;
  /** The kind of arm it is, for what works with a kind. */
  readonly family?: Family;
  /** What a coupling has set on it: see pairSchemas.ts. */
  readonly edge?: { readonly patternId: string; readonly reach: number };
  readonly calledIn?: boolean;
  readonly crosses?: { readonly times: number; readonly radius: number };
  readonly spinsOnVent?: boolean;
  readonly echoesFromMs?: number;
  /** What your head and back make of it in this step: see armed.ts. */
  readonly now?: GunNow;
}

/** What only holds for a step, by what the rest of the mech is doing. */
export interface GunNow {
  /** It aims itself at an enemy it can see within `range`, and fires by the trigger as ever. */
  readonly seeks?: { readonly range: number };
  /** An arm that aims itself goes for this enemy first, by its id as marks keep it. */
  readonly onto?: number;
  /** It fires, trigger or none. */
  readonly fires?: boolean;
  /** It does not fire, whatever the trigger says. */
  readonly rests?: boolean;
  /** An overheat does not lock it. */
  readonly runsOn?: boolean;
  /** Its bullets' damage, in place of its pattern's own. */
  readonly damage?: number;
  /** Its shots go into the bank in this slot. */
  readonly banks?: GearSlot;
  /** Its missiles come from the rack in this slot. */
  readonly fed?: GearSlot;
  /** With each shot it fires a round of the gun in this slot too, or all of that gun's shot. */
  readonly feeds?: { readonly slot: GearSlot; readonly whole: boolean };
  /** With each shot it fires a round behind. */
  readonly behind?: boolean;
}

/** One arm's trigger: when it may fire next, and the emitter its shots fire through. */
export interface Gun {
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
  /** Whether a shield is held up. */
  up: boolean;
  /** A blade's last sweep. */
  readonly sweep: Sweep;
  /** Steps since its last shot, sweep or stopped bullet: 0 in the step it was. Null before the first. */
  sinceShot: number | null;
  /** The way that one went, in radians. */
  shotAngle: number;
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
  sinceShot: null,
  shotAngle: 0,
});

export function createWeapon(): Weapon {
  return { heat: createHeat(), guns: perSlot(createGun) };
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
 * those that go by it.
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
): PerSlot<number> {
  stepHeat(weapon.heat, heat);
  const locked = isOverheated(weapon.heat);
  const shots = perSlot(() => 0);
  for (const slot of GEAR_SLOTS) {
    const wanted = wantsToFire(weapon.guns[slot], guns[slot], held, targets[slot]);
    shots[slot] = pullTrigger(weapon.guns[slot], wanted, locked, guns[slot], dash);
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
  if (!settings || settings.now?.rests) return false;
  // One that charges has to be let go to fire, so it is held until it is full.
  if (settings.now?.fires) return !settings.charge || chargeShare(gun, settings) < 1;
  return settings.auto ? sees : held;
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

/** One arm's trigger for one step. Returns the shot's charge: 0 if it does not fire. */
function pullTrigger(
  gun: Gun,
  held: boolean,
  locked: boolean,
  settings: GunSettings | null,
  dash: DashNow,
): number {
  if (settings?.now?.runsOn) locked = false;
  if (gun.sinceShot !== null) gun.sinceShot += 1;
  if (gun.sweep.age !== null) gun.sweep.age += 1;
  gun.up = held && !locked && settings?.shield !== undefined;
  gun.spin = settings?.spin ? climbed(gun.spin, held && !locked, settings.spin) : 0;
  gun.ramp = settings?.ramp ? climbed(gun.ramp, held && !locked, settings.ramp) : 0;
  const free = settings !== null && !settings.shield && !locked && !isFiring(gun.emitter);
  if (settings?.charge) {
    const filled = settings.onDash === 'charge' && dash.lasts;
    return pullCharged(gun, held, free, settings, settings.charge, filled);
  }
  gun.charge = 0;
  const dashed = settings?.onDash === 'fire' && dash.begins;
  const fires = free && (dashed || (held && gun.reload <= 0));
  if (fires) {
    const rate = fireRateNow(settings, gun.spin) * rampRate(settings.ramp, gun.ramp);
    gun.reload += stepsIn(1000 / rate);
  }
  gun.reload -= 1;
  // A shot due part way through a step fires late, and the next one comes
  // that much sooner. Once the arm stops firing it simply waits, ready.
  if (!held || !free) gun.reload = Math.max(0, gun.reload);
  return fires ? 1 : 0;
}

/** An arm's fire rate with this much spin, from 0 to 1. One that does not spin up always has its full rate. */
export function fireRateNow({ fireRate, spin }: GunSettings, share: number): number {
  return spin ? fireRate * (spin.startShare + (1 - spin.startShare) * share) : fireRate;
}

/**
 * A charged arm's trigger for one step. Holding it charges the arm once it
 * is ready to fire; letting go fires, if it was held for at least minMs.
 * One that is `filled` has its full charge at once. An overheat drops it.
 */
function pullCharged(
  gun: Gun,
  held: boolean,
  free: boolean,
  settings: GunSettings,
  charge: ChargeSettings,
  filled: boolean,
): number {
  const ready = free && gun.reload <= 0;
  let share = 0;
  if (held && ready) {
    gun.charge = filled ? Math.max(gun.charge, Math.ceil(stepsIn(charge.fullMs))) : gun.charge + 1;
  } else {
    if (!held && ready && gun.charge > 0 && gun.charge >= stepsIn(charge.minMs)) {
      share = chargeShare(gun, settings);
      gun.reload += stepsIn(1000 / settings.fireRate);
    }
    gun.charge = 0;
  }
  gun.reload = Math.max(0, gun.reload - 1);
  return share;
}
