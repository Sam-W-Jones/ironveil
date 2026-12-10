/**
 * The draw order, from the floor up (plan, task 9): the room with its cover,
 * parts lying on the floor, marks on the floor, the mechs, effects, your
 * bullets, enemy bullets and the hitbox. Nothing but the hitbox is ever drawn over an enemy bullet, so no
 * warning, flash or burst can hide one. The HUD is a separate scene drawn
 * over all of these.
 */
export const LAYER = {
  room: 0,
  /** Salvage: parts on the floor, under every warning and mech. */
  salvage: 3,
  /** Spawn warnings: rings on the floor, under every mech. */
  floorMarks: 5,
  mechs: 10,
  /** Death bursts: over the mechs, under every bullet. */
  effects: 15,
  playerBullets: 20,
  enemyBullets: 30,
  hitbox: 40,
} as const;
