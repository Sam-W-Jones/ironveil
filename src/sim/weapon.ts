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

/** An arm's gun, from its part (see build.ts). */
export interface GunSettings {
  /** The pattern each shot fires, from patterns.json. */
  readonly patternId: string;
  /** Shots a second while the trigger is held. */
  readonly fireRate: number;
  /** Heat each shot adds. */
  readonly heatPerShot: number;
}

/** The player's gun: its trigger, its heat and the emitter it fires through. */
export interface Weapon {
  /**
   * Steps until the gun may fire again. While the trigger stays held it keeps
   * any fraction of a step left over, so 8 shots a second (one per 7.5
   * steps) come 8 and 7 steps apart in turn and average exactly 8.
   */
  reload: number;
  readonly heat: Heat;
  readonly emitter: Emitter;
}

export function createWeapon(): Weapon {
  return { reload: 0, heat: createHeat(), emitter: createEmitter() };
}

/**
 * Runs the trigger and the heat for one step. Returns true if a shot fires
 * in this step: the caller then starts its pattern. The gun fires while the
 * trigger is held, at its fire rate, unless it is overheated or still firing
 * the last shot's pattern. With no gun, as when the arm is empty, only the
 * heat runs.
 */
export function pullTrigger(
  weapon: Weapon,
  held: boolean,
  gun: GunSettings | null,
  heat: HeatSettings,
): boolean {
  stepHeat(weapon.heat, heat);
  const free = gun !== null && !isOverheated(weapon.heat) && !isFiring(weapon.emitter);
  const fires = held && free && weapon.reload <= 0;
  if (fires) {
    weapon.reload += stepsIn(1000 / gun.fireRate);
    addShotHeat(weapon.heat, gun.heatPerShot, heat);
  }
  weapon.reload -= 1;
  // A shot due part way through a step fires late, and the next one comes
  // that much sooner. Once the gun stops firing it simply waits, ready.
  if (!held || !free) weapon.reload = Math.max(0, weapon.reload);
  return fires;
}
