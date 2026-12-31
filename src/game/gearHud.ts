import type Phaser from 'phaser';
import type { Tuning } from '../config/tuning';
import type { MechStats } from '../sim/build';
import { headAs } from '../sim/worn';
import { toColor } from './color';

/** With a pyrometer, marks on the heat bar where the shots grow: `y` is the bar's middle, and it is `share` full. */
export function drawHeatSteps(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  share: number,
  stats: MechStats,
  { hud, bullets }: Tuning,
): void {
  for (const { at } of headAs(stats, 'pyrometer')?.steps ?? []) {
    // It takes your bullets' colour once the heat has passed it.
    g.fillStyle(toColor(share >= at ? bullets.playerColor : hud.textColor));
    g.fillRect(x + hud.barWidth * at - 1, y - hud.barHeight, 2, hud.barHeight * 2);
  }
}
