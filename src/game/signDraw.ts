import type Phaser from 'phaser';
import { toColor } from './color';
import { SIGN_PIECES, type SignId } from './signs';

/** Draws a sign `size` across with its middle at (x, y). */
export function drawSign(
  g: Phaser.GameObjects.Graphics,
  sign: SignId,
  x: number,
  y: number,
  size: number,
  colour: string,
  alpha = 1,
): void {
  g.fillStyle(toColor(colour), alpha);
  const half = size / 2;
  for (const piece of SIGN_PIECES[sign]) {
    g.beginPath();
    piece.forEach((at, i) => {
      if (i === 0) g.moveTo(x + at.x * half, y + at.y * half);
      else g.lineTo(x + at.x * half, y + at.y * half);
    });
    g.closePath();
    g.fillPath();
  }
}
