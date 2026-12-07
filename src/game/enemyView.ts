import type Phaser from 'phaser';
import type { Tuning } from '../config/tuning';
import { isActive, type Enemy } from '../sim/enemies';
import { stepsIn } from '../sim/time';
import { toColor } from './color';

/**
 * Draws the enemies with one Graphics object, redrawn every frame, since
 * there are only a few. A Husk is a round frame with its gun pointing at you.
 * While it warms up it flashes, see-through in every other blinkMs, starting
 * see-through. A placeholder look until the readability pass.
 */
export class EnemyView {
  private readonly g: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene, depth: number) {
    this.g = scene.add.graphics().setDepth(depth);
  }

  /** Places each enemy between its last two steps, by `alpha` from 0 to 1. */
  draw(
    enemies: readonly Enemy[],
    alpha: number,
    look: Tuning['husk'],
    settings: Tuning['enemies'],
  ): void {
    const { g } = this;
    g.clear();
    for (const enemy of enemies) {
      const x = enemy.prevX + (enemy.x - enemy.prevX) * alpha;
      const y = enemy.prevY + (enemy.y - enemy.prevY) * alpha;
      const radius = enemy.def.radius;
      const faint =
        !isActive(enemy, settings) && Math.floor(enemy.age / stepsIn(look.blinkMs)) % 2 === 0;
      const shade = faint ? look.warmupAlpha : 1;
      g.fillStyle(toColor(look.bodyColor), shade);
      g.fillCircle(x, y, radius);
      // Inside the body's edge, so what you see is exactly what you can hit.
      // The Canvas renderer ignores a line width of 0 and keeps the last one.
      if (look.edgeWidth > 0) {
        g.lineStyle(look.edgeWidth, toColor(look.edgeColor), shade);
        g.strokeCircle(x, y, Math.max(0, radius - look.edgeWidth / 2));
      }
      g.lineStyle(look.barrelWidth, toColor(look.barrelColor), shade);
      g.lineBetween(x, y, x + Math.cos(enemy.facing) * radius, y + Math.sin(enemy.facing) * radius);
    }
  }
}
