/**
 * What Phaser draws over the 3D picture, in order from the bottom. Nothing
 * but the hitbox is ever drawn over an enemy bullet, so no warning, flash or
 * burst can hide one: everything 3D is on the canvas below. The HUD is a
 * separate scene drawn over all of these.
 */
export const LAYER = {
  /** The scanner's lines, under every bullet. */
  floorMarks: 5,
  /** The pulse's ring, and the sparks of near misses. */
  effects: 15,
  playerBullets: 20,
  enemyBullets: 30,
  hitbox: 40,
} as const;
