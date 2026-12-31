import type { MechStats } from './build';
import { cutBullets } from './sweep';
import { addShotHeat, isOverheated } from './heat';
import { GEAR_SLOTS } from './slots';
import type { World } from './world';

/**
 * Barrels that grind (Phase 12: an arm's `grind`): once a spinning arm is far
 * enough up its spin, the enemy bullets in an arc in front of you are ground
 * away, each for a little heat. Nothing fires from it: it is the barrels'
 * turning that does it. An overheat stops them, and so does a mech that is down.
 */
export interface GrindSettings {
  /** How far out from the mech's centre it reaches, in pixels. */
  readonly radius: number;
  /** Half of its arc, in radians, either side of the aim. */
  readonly half: number;
  /** How far up its spin the arm must be, from 0 to 1. */
  readonly spinShare: number;
  /** Heat each bullet ground away adds. */
  readonly heatPerBullet: number;
}

/** Whether an arm's barrels are grinding now. */
export const isGrinding = (spin: number, settings: GrindSettings | undefined): boolean =>
  settings !== undefined && spin >= settings.spinShare;

/** Grinds the bullets in the way of every grinding arm. It runs with the shields, last before the hits. */
export function grindBullets(world: World, stats: MechStats): void {
  const { player, enemyBullets, tally } = world;
  const { heat, guns } = player.weapon;
  for (const slot of GEAR_SLOTS) {
    const grind = stats.guns[slot]?.grind;
    const gun = guns[slot];
    if (!grind || !isGrinding(gun.spin, grind) || isOverheated(heat)) continue;
    const { x, y, aim } = player;
    const arc = { x, y, reach: grind.radius, heading: aim, half: grind.half };
    const ground = cutBullets(enemyBullets, arc);
    if (ground === 0) continue;
    addShotHeat(heat, grind.heatPerBullet * ground, stats.heat, false);
    gun.sinceShot = 0;
    gun.shotAngle = aim;
    tally.ground += ground;
  }
}
