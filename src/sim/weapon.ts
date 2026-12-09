import {
  addShotHeat,
  createHeat,
  isOverheated,
  stepHeat,
  type Heat,
  type HeatSettings,
} from './heat';
import { createEmitter, isFiring, type Emitter } from './patterns';
import { stepsIn } from './time';

/** The two arm slots, left first. Both fire from the left button. */
export const ARM_SLOTS = ['leftArm', 'rightArm'] as const;
export type ArmSlot = (typeof ARM_SLOTS)[number];

/** One value for each arm. */
export type PerArm<T> = Readonly<Record<ArmSlot, T>>;

/** How a charged arm charges: see ArmPartSchema in schemas.ts. */
export interface ChargeSettings {
  readonly fullMs: number;
  readonly minMs: number;
  readonly fullDamage: number;
}

/** An arm's gun, from its part (see build.ts). */
export interface GunSettings {
  /** The pattern each shot fires, from patterns.json. */
  readonly patternId: string;
  /** Shots a second while the trigger is held: a charged arm's most. */
  readonly fireRate: number;
  /** Heat each shot adds: a charged arm's at full charge. */
  readonly heatPerShot: number;
  /** How far out from the arm's mount its shots start. */
  readonly barrelLength: number;
  /** Null for an arm that fires while the trigger is held. */
  readonly charge: ChargeSettings | null;
  /** Whether each shot is a single bullet of the pattern, as an offline arm's are. */
  readonly single: boolean;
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
}

/** The mech's weapons: a gun in each arm, and the heat both arms share. */
export interface Weapon {
  /** Shared by both arms: an overheat locks them both. */
  readonly heat: Heat;
  readonly guns: PerArm<Gun>;
}

export function createWeapon(): Weapon {
  return {
    heat: createHeat(),
    guns: {
      leftArm: { reload: 0, charge: 0, emitter: createEmitter() },
      rightArm: { reload: 0, charge: 0, emitter: createEmitter() },
    },
  };
}

/**
 * Runs both triggers and the shared heat for one step, and says which arms
 * fire a shot in it, as the shot's charge: 0 for none, 1 for a full one. The
 * caller then starts their patterns. Each arm fires while the trigger is
 * held, at its own fire rate, or a charged arm when the trigger is let go,
 * unless the heat has locked the arms or the arm is still firing its last
 * shot's pattern. An empty arm (null) never fires. A shot adds its charge's
 * share of the arm's heat per shot.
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
): PerArm<number> {
  stepHeat(weapon.heat, heat);
  const locked = isOverheated(weapon.heat);
  const left = pullTrigger(weapon.guns.leftArm, held, locked, guns.leftArm);
  const right = pullTrigger(weapon.guns.rightArm, held, locked, guns.rightArm);
  if (left > 0 && guns.leftArm) addShotHeat(weapon.heat, guns.leftArm.heatPerShot * left, heat);
  if (right > 0 && guns.rightArm) {
    addShotHeat(weapon.heat, guns.rightArm.heatPerShot * right, heat);
  }
  return { leftArm: left, rightArm: right };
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
  const free = settings !== null && !locked && !isFiring(gun.emitter);
  if (settings?.charge) return pullCharged(gun, held, free, settings, settings.charge);
  gun.charge = 0;
  const fires = held && free && gun.reload <= 0;
  if (fires) gun.reload += stepsIn(1000 / settings.fireRate);
  gun.reload -= 1;
  // A shot due part way through a step fires late, and the next one comes
  // that much sooner. Once the arm stops firing it simply waits, ready.
  if (!held || !free) gun.reload = Math.max(0, gun.reload);
  return fires ? 1 : 0;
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
