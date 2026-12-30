import {
  addShotHeat,
  createHeat,
  isOverheated,
  stepHeat,
  type Heat,
  type HeatSettings,
} from './heat';
import { createEmitter, isFiring, type Emitter } from './patterns';
import type { ShieldSettings } from './shield';
import { createSweep, type Sweep, type SweepSettings } from './sweep';
import { stepsIn } from './time';

/** The two arm slots, left first. Both fire from the left button. */
export const ARM_SLOTS = ['leftArm', 'rightArm'] as const;
export type ArmSlot = (typeof ARM_SLOTS)[number];

/** One value for each arm. */
export type PerArm<T> = Readonly<Record<ArmSlot, T>>;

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
  /** Whether a shield is held up. */
  up: boolean;
  /** A blade's last sweep. */
  readonly sweep: Sweep;
  /** Steps since its last shot, sweep or stopped bullet: 0 in the step it was. Null before the first. */
  sinceShot: number | null;
  /** The way that one went, in radians. */
  shotAngle: number;
}

/** The mech's weapons: a gun in each arm, and the heat both arms share. */
export interface Weapon {
  /** Shared by both arms: an overheat locks them both. */
  readonly heat: Heat;
  readonly guns: PerArm<Gun>;
}

const createGun = (): Gun => ({
  reload: 0,
  charge: 0,
  emitter: createEmitter(),
  spin: 0,
  up: false,
  sweep: createSweep(),
  sinceShot: null,
  shotAngle: 0,
});

export function createWeapon(): Weapon {
  return { heat: createHeat(), guns: { leftArm: createGun(), rightArm: createGun() } };
}

const NO_TARGETS: PerArm<boolean> = { leftArm: false, rightArm: false };

/**
 * Runs both triggers and the shared heat for one step, and says which arms
 * fire a shot in it, as the shot's charge: 0 for none, 1 for a full one. The
 * caller then starts their patterns. Each arm fires while the trigger is
 * held, at its own fire rate, or a charged arm when the trigger is let go,
 * unless the heat has locked the arms or the arm is still firing its last
 * shot's pattern. An empty arm (null) never fires. A shot adds its charge's
 * share of the arm's heat per shot. An arm that aims itself goes by
 * `targets`, whether it has one, and not by the trigger. A shield is held up
 * rather than fired: it never gives a shot.
 *
 * Both arms go by the heat as it was at the start of the step, so neither
 * comes first. If their shots together reach the capacity, both fire, and
 * then the heat locks them both.
 */
export function pullTriggers(
  weapon: Weapon,
  held: boolean,
  guns: PerArm<GunSettings | null>,
  heat: HeatSettings,
  targets: PerArm<boolean> = NO_TARGETS,
): PerArm<number> {
  stepHeat(weapon.heat, heat);
  const locked = isOverheated(weapon.heat);
  const shots = { leftArm: 0, rightArm: 0 };
  for (const slot of ARM_SLOTS) {
    const wanted = guns[slot]?.auto ? targets[slot] : held;
    shots[slot] = pullTrigger(weapon.guns[slot], wanted, locked, guns[slot]);
  }
  for (const slot of ARM_SLOTS) {
    const settings = guns[slot];
    if (shots[slot] === 0 || !settings) continue;
    addShotHeat(weapon.heat, settings.heatPerShot * shots[slot], heat, !settings.auto);
  }
  return shots;
}

/** Drops both arms' charges without firing them, as when the mech goes down. */
export function dropCharges(weapon: Weapon): void {
  weapon.guns.leftArm.charge = 0;
  weapon.guns.rightArm.charge = 0;
}

/** How charged each arm is, from 0 to 1. */
export function chargeShares(weapon: Weapon, guns: PerArm<GunSettings | null>): PerArm<number> {
  return {
    leftArm: chargeShare(weapon.guns.leftArm, guns.leftArm),
    rightArm: chargeShare(weapon.guns.rightArm, guns.rightArm),
  };
}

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
  const { charge } = settings;
  return charge ? Math.max(1, Math.round(charge.fullDamage * share)) : patternDamage;
}

/** One arm's trigger for one step. Returns the shot's charge: 0 if it does not fire. */
function pullTrigger(gun: Gun, held: boolean, locked: boolean, settings: GunSettings | null) {
  if (gun.sinceShot !== null) gun.sinceShot += 1;
  if (gun.sweep.age !== null) gun.sweep.age += 1;
  gun.up = held && !locked && settings?.shield !== undefined;
  gun.spin = settings?.spin ? spun(gun.spin, held && !locked, settings.spin) : 0;
  const free = settings !== null && !settings.shield && !locked && !isFiring(gun.emitter);
  if (settings?.charge) return pullCharged(gun, held, free, settings, settings.charge);
  gun.charge = 0;
  const fires = held && free && gun.reload <= 0;
  if (fires) gun.reload += stepsIn(1000 / fireRateNow(settings, gun.spin));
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

/** The spin one step on: up while the arm fires, down while it does not. */
function spun(spin: number, firing: boolean, { upMs, downMs }: SpinSettings): number {
  const steps = stepsIn(firing ? upMs : downMs);
  const change = steps > 0 ? 1 / steps : 1;
  return firing ? Math.min(1, spin + change) : Math.max(0, spin - change);
}

/**
 * A charged arm's trigger for one step. Holding it charges the arm once it
 * is ready to fire; letting go fires, if it was held for at least minMs.
 * An overheat drops the charge.
 */
function pullCharged(
  gun: Gun,
  held: boolean,
  free: boolean,
  settings: GunSettings,
  charge: ChargeSettings,
): number {
  const ready = free && gun.reload <= 0;
  let share = 0;
  if (held && ready) {
    gun.charge += 1;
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
