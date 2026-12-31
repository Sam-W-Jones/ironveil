import { crossesRim } from './arc';
import type { MechStats } from './build';
import { isPhantom, removeBullet } from './bullets';
import { addShotHeat, isOverheated } from './heat';
import { ARM_SLOTS, type GunSettings, type PerArm, type Weapon } from './weapon';
import { turnBack } from './turned';
import type { World } from './world';

/**
 * A shield on an arm (plan, Phase 4: the bulwark shield). While the trigger
 * is held it is up, in front of the mech whichever arm it is on, and stops
 * the enemy bullets that come in through it. Each adds heat, and an overheat
 * drops it. It does not stop an enemy's body, nor a bullet already past it.
 */
export interface ShieldSettings {
  /** How far in front of the mech's centre it stands, in pixels. */
  readonly radius: number;
  /** Half of its arc, in radians, either side of the aim. */
  readonly half: number;
  /** Heat each bullet it stops adds. */
  readonly heatPerBullet: number;
  /** The share of its speed the mech walks at while it is up. */
  readonly speedShare: number;
  /** Whether the bullets it stops go back as yours: see turned.ts. */
  readonly turns?: boolean;
  /** For a shield that strikes with a dash: see shieldRam.ts. */
  readonly ram?: { readonly damage: number; readonly shove: number; readonly reach: number };
  /** A strike of another arm throws it, as this pattern: see discus.ts. */
  readonly throws?: { readonly patternId: string };
}

/** The share of its speed the mech walks at, with whatever shields are up. Two slow it no more than one. */
export function shieldPace(weapon: Weapon, guns: PerArm<GunSettings | null>): number {
  let share = 1;
  for (const slot of ARM_SLOTS) {
    const shield = guns[slot]?.shield;
    if (shield && weapon.guns[slot].up) share = Math.min(share, shield.speedShare);
  }
  return share;
}

/** Stops the enemy bullets that met a raised shield this step. */
export function stepShields(world: World, stats: MechStats): void {
  const { player, enemyBullets: bullets, tally } = world;
  const { heat, guns } = player.weapon;
  for (const slot of ARM_SLOTS) {
    const shield = stats.guns[slot]?.shield;
    const gun = guns[slot];
    if (!shield || !gun.up) continue;
    const { x, y, prevX, prevY, aim } = player;
    const arc = { x, y, reach: shield.radius, heading: aim, half: shield.half };
    // From the end, so the bullet a removal moves into slot i has been checked.
    for (let i = bullets.count - 1; i >= 0 && !isOverheated(heat); i--) {
      // A phantom goes through a shield as it goes through you.
      if (isPhantom(bullets, i)) continue;
      const fromX = bullets.prevX[i] - prevX;
      const fromY = bullets.prevY[i] - prevY;
      const toX = bullets.x[i] - x;
      const toY = bullets.y[i] - y;
      if (!crossesRim(fromX, fromY, toX, toY, bullets.radius[i], arc)) continue;
      gun.shotAngle = Math.atan2(toY, toX);
      gun.sinceShot = 0;
      if (shield.turns) turnBack(world, i);
      else removeBullet(bullets, i);
      addShotHeat(heat, shield.heatPerBullet, stats.heat);
      tally.blocks += 1;
      tally.armShots[slot] += 1;
    }
    if (isOverheated(heat)) gun.up = false;
  }
}
