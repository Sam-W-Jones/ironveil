import type { Tuning } from '../config/tuning';
import { addShotHeat, createHeat, isOverheated, stepHeat, type Heat } from './heat';
import { createEmitter, isFiring, type Emitter } from './patterns';
import { stepsIn } from './time';

/**
 * The player's gun: its trigger, its heat and the emitter it fires through.
 * Phase 2's arm parts will choose the pattern each gun fires. Until then the
 * player always fires this one, which the content check requires.
 */
export const PLAYER_PATTERN_ID = 'autocannon';

/** The tuning groups the gun reads. */
export type WeaponTuning = Pick<Tuning, 'weapon' | 'heat'>;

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
 * trigger is held, at `weapon.fireRate`, unless it is overheated or still
 * firing the last shot's pattern.
 */
export function pullTrigger(weapon: Weapon, held: boolean, settings: WeaponTuning): boolean {
  stepHeat(weapon.heat, settings.heat);
  const free = !isOverheated(weapon.heat) && !isFiring(weapon.emitter);
  const fires = held && free && weapon.reload <= 0;
  if (fires) {
    weapon.reload += stepsIn(1000 / settings.weapon.fireRate);
    addShotHeat(weapon.heat, settings.heat);
  }
  weapon.reload -= 1;
  // A shot due part way through a step fires late, and the next one comes
  // that much sooner. Once the gun stops firing it simply waits, ready.
  if (!held || !free) weapon.reload = Math.max(0, weapon.reload);
  return fires;
}
