import type Phaser from 'phaser';
import type { Tuning } from '../config/tuning';
import type { World } from '../sim/world';
import { toColor } from './color';
import { sparkOf } from './grazeSpark';
import { LAYER } from './layers';

/** Draws the sparks of near misses, under every bullet: see grazeSpark.ts. */
export class GrazeView {
  private readonly sparks: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene) {
    this.sparks = scene.add.graphics().setDepth(LAYER.effects);
  }

  /** For this frame, `alpha` of the way through the last step, with the mech drawn at (x, y). */
  draw({ grazes }: World, tuning: Tuning, x: number, y: number, alpha: number): void {
    const g = this.sparks;
    g.clear();
    if (grazes.length === 0) return;
    const { color, width } = tuning.grazeSpark;
    for (const graze of grazes) {
      const spark = sparkOf(graze, { x, y }, tuning, alpha);
      if (!spark) continue;
      g.lineStyle(width, toColor(color), spark.alpha);
      for (const { x0, y0, x1, y1 } of spark.strokes) g.lineBetween(x0, y0, x1, y1);
    }
  }
}
