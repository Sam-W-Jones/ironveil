import type Phaser from 'phaser';
import type { Tuning } from '../config/tuning';
import { toColor } from './color';
import type { Box } from './hudLayout';

/**
 * Draws the dark backing under a part of the HUD, in the view's background
 * colour: a core `shade` dark with a feathered edge `shadeSoft` wide made of
 * a few fainter, larger layers.
 */
export function shade(g: Phaser.GameObjects.Graphics, box: Box, { hud, view }: Tuning): void {
  if (hud.shade <= 0) return;
  const layers = hud.shadeSoft > 0 ? 3 : 0;
  // The layers lie over one another, so each is as faint as it takes for the core to be `shade` dark.
  const alpha = 1 - (1 - hud.shade) ** (1 / (layers + 1));
  for (let i = layers; i >= 0; i--) {
    const grow = (hud.shadeSoft * i) / Math.max(1, layers);
    g.fillStyle(toColor(view.background), alpha);
    g.fillRect(
      box.left - grow,
      box.top - grow,
      box.right - box.left + grow * 2,
      box.bottom - box.top + grow * 2,
    );
  }
}
