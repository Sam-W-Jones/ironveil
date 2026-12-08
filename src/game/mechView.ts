import type Phaser from 'phaser';
import type { Tuning } from '../config/tuning';
import { toColor } from './color';

/**
 * Draws the player's mech around the Graphics object's origin, with the gun
 * pointing right (rotation 0). The scene then only moves and turns it each
 * frame, and redraws it when the look changes in the debug panel. The shape
 * is placeholder art.
 */
export function drawMech(g: Phaser.GameObjects.Graphics, look: Tuning['mech']): void {
  g.clear();
  const half = look.size / 2;
  g.fillStyle(toColor(look.bodyColor));
  g.fillRect(-half, -half, look.size, look.size);
  // The Canvas renderer ignores a line width of 0 and keeps the last one.
  if (look.edgeWidth > 0) {
    g.lineStyle(look.edgeWidth, toColor(look.edgeColor));
    g.strokeRect(-half, -half, look.size, look.size);
  }
  if (look.barrelLength > 0) {
    g.fillStyle(toColor(look.barrelColor));
    g.fillRect(0, -look.barrelWidth / 2, look.barrelLength, look.barrelWidth);
  }
}

/**
 * Draws the mech's outline filled with its hit colour, the same way round as
 * drawMech. The scene lays it over the mech after a hit, fading it out.
 */
export function drawMechFlash(g: Phaser.GameObjects.Graphics, look: Tuning['mech']): void {
  g.clear();
  const half = look.size / 2;
  g.fillStyle(toColor(look.hitColor));
  g.fillRect(-half, -half, look.size, look.size);
  if (look.barrelLength > 0) {
    g.fillRect(0, -look.barrelWidth / 2, look.barrelLength, look.barrelWidth);
  }
}

/**
 * Draws the hitbox around the Graphics object's origin: a dot exactly the
 * size of the part bullets can hit, with its ring outside that size.
 */
export function drawHitbox(
  g: Phaser.GameObjects.Graphics,
  radius: number,
  look: Tuning['hitbox'],
): void {
  g.clear();
  g.fillStyle(toColor(look.color));
  g.fillCircle(0, 0, radius);
  if (look.outlineWidth > 0) {
    g.lineStyle(look.outlineWidth, toColor(look.outlineColor));
    g.strokeCircle(0, 0, radius + look.outlineWidth / 2);
  }
}
