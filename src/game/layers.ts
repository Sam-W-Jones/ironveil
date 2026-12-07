/**
 * The draw order, from the floor up. Later tasks fill the gaps: bullets sit
 * between the mechs and the hitbox, and the hitbox is always on top. The HUD
 * is a separate scene drawn over all of these.
 */
export const LAYER = {
  room: 0,
  mechs: 10,
  playerBullets: 20,
  enemyBullets: 30,
  hitbox: 40,
} as const;
