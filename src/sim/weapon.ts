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

/** An arm's gun, from its part (see build.ts). */
export interface GunSettings {
  /** The pattern each shot fires, from patterns.json. */
  readonly patternId: string;
  /** Shots a second while the trigger is held. */
  readonly fireRate: number;
  /** Heat each shot adds. */
  readonly heatPerShot: number;
  /** How far out from the arm's mount its shots start. */
  readonly barrelLength: number;
}

/** One arm's trigger: when it may fire next, and the emitter its shots fire through. */
export interface Gun {
  /**
   * Steps until the arm may fire again. While the trigger stays held it
   * keeps any fraction of a step left over, so 8 shots a second (one per 7.5
   * steps) come 8 and 7 steps apart in turn and average exactly 8.
   */
  reload: number;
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
      leftArm: { reload: 0, emitter: createEmitter() },
      rightArm: { reload: 0, emitter: createEmitter() },
    },
  };
}

/**
 * Runs both triggers and the shared heat for one step, and says which arms
 * fire a shot in it: the caller then starts their patterns. Each arm fires
 * while the trigger is held, at its own fire rate, unless the heat has
 * locked the arms or the arm is still firing its last shot's pattern. An
 * empty arm (null) never fires.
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
): PerArm<boolean> {
  stepHeat(weapon.heat, heat);
  const locked = isOverheated(weapon.heat);
  const left = pullTrigger(weapon.guns.leftArm, held, locked, guns.leftArm);
  const right = pullTrigger(weapon.guns.rightArm, held, locked, guns.rightArm);
  if (left && guns.leftArm) addShotHeat(weapon.heat, guns.leftArm.heatPerShot, heat);
  if (right && guns.rightArm) addShotHeat(weapon.heat, guns.rightArm.heatPerShot, heat);
  return { leftArm: left, rightArm: right };
}

/** One arm's trigger for one step. Returns whether it fires. */
function pullTrigger(gun: Gun, held: boolean, locked: boolean, settings: GunSettings | null) {
  const free = settings !== null && !locked && !isFiring(gun.emitter);
  const fires = held && free && gun.reload <= 0;
  if (fires) gun.reload += stepsIn(1000 / settings.fireRate);
  gun.reload -= 1;
  // A shot due part way through a step fires late, and the next one comes
  // that much sooner. Once the arm stops firing it simply waits, ready.
  if (!held || !free) gun.reload = Math.max(0, gun.reload);
  return fires;
}
