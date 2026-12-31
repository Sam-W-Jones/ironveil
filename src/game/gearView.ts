import type Phaser from 'phaser';
import type { Tuning } from '../config/tuning';
import type { MechStats } from '../sim/build';
import { isActive } from '../sim/enemies';
import { isClear } from '../sim/sight';
import type { World } from '../sim/world';
import { headAs } from '../sim/worn';
import { toColor } from './color';
import { LAYER } from './layers';

/**
 * What your head shows over the 3D picture and not in it: with a near sight,
 * the enemies near you that cover hides, as outlines that lie over the cover.
 */
export class GearView {
  private readonly outlines: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene) {
    this.outlines = scene.add.graphics().setDepth(LAYER.floorMarks);
  }

  draw({ player, enemies, arena }: World, stats: MechStats, tuning: Tuning, alpha: number): void {
    const g = this.outlines;
    g.clear();
    const near = headAs(stats, 'near');
    if (!near) return;
    const colour = toColor(tuning.bullets.playerColor);
    for (const enemy of enemies) {
      const { radius } = enemy.def;
      const gap = Math.hypot(enemy.x - player.x, enemy.y - player.y) - radius;
      if (gap > near.seesPx || !isActive(enemy, tuning.enemies)) continue;
      // What you can see already needs no outline.
      if (isClear(player, enemy, 0, arena)) continue;
      const x = enemy.prevX + (enemy.x - enemy.prevX) * alpha;
      const y = enemy.prevY + (enemy.y - enemy.prevY) * alpha;
      const strength = Math.min(1, (near.seesPx - gap) / 60);
      g.fillStyle(colour, 0.22 * strength);
      g.fillCircle(x, y, radius);
      g.lineStyle(2, colour, 0.9 * strength);
      g.strokeCircle(x, y, radius);
      // The way it faces, which says what it is about to do.
      const [cos, sin] = [Math.cos(enemy.facing), Math.sin(enemy.facing)];
      g.lineBetween(
        x + cos * radius,
        y + sin * radius,
        x + cos * radius * 1.7,
        y + sin * radius * 1.7,
      );
    }
  }
}
