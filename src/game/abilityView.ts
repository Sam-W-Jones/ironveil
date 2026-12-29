import type Phaser from 'phaser';
import type { Tuning } from '../config/tuning';
import type { MechStats } from '../sim/build';
import { forecast } from '../sim/scanner';
import { stepsIn } from '../sim/time';
import type { World } from '../sim/world';
import { toColor } from './color';
import { LAYER } from './layers';

/**
 * What the head and back parts show: the scanner's warnings, lines on the
 * floor from each enemy along each bullet of its next volley, and the
 * pulse's ring, growing from the mech and fading.
 */
export class AbilityView {
  private readonly warnings: Phaser.GameObjects.Graphics;
  private readonly ring: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene) {
    // Under every bullet. Like everything on this canvas, they lie over the mechs.
    this.warnings = scene.add.graphics().setDepth(LAYER.floorMarks);
    // Over the mechs, under every bullet.
    this.ring = scene.add.graphics().setDepth(LAYER.effects);
  }

  /**
   * Draws both for this frame, `alpha` of the way through the last step,
   * with the mech drawn at (x, y).
   */
  draw(world: World, stats: MechStats, tuning: Tuning, x: number, y: number, alpha: number) {
    this.drawWarnings(world, stats, tuning, alpha);
    this.drawRing(world, stats, tuning, x, y, alpha);
  }

  /** Each warning grows stronger as its volley nears, and is strongest in the step before. */
  private drawWarnings(world: World, stats: MechStats, tuning: Tuning, alpha: number): void {
    const g = this.warnings;
    g.clear();
    const { scanner } = stats;
    if (!scanner) return;
    const warnSteps = stepsIn(scanner.warnMs);
    const look = tuning.scanner;
    for (const enemy of world.enemies) {
      const next = forecast(enemy, world.content, tuning.enemies, world.player, scanner.warnMs);
      if (!next) continue;
      const strength = look.alpha * (1 - (next.steps - 1) / Math.max(1, warnSteps));
      g.lineStyle(look.width, toColor(look.color), strength);
      const ex = enemy.prevX + (enemy.x - enemy.prevX) * alpha;
      const ey = enemy.prevY + (enemy.y - enemy.prevY) * alpha;
      const from = enemy.def.radius;
      const to = from + look.length;
      for (const heading of next.headings) {
        const cos = Math.cos(heading);
        const sin = Math.sin(heading);
        g.lineBetween(ex + cos * from, ey + sin * from, ex + cos * to, ey + sin * to);
      }
    }
  }

  /** The ring reaches the pulse's radius as it fades out, over pulse.ringMs. */
  private drawRing(
    world: World,
    stats: MechStats,
    tuning: Tuning,
    x: number,
    y: number,
    alpha: number,
  ): void {
    const g = this.ring;
    g.clear();
    const { age } = world.player.pulse;
    if (!stats.pulse || age === null) return;
    const look = tuning.pulse;
    const share = (age + alpha) / Math.max(1, stepsIn(look.ringMs));
    if (share >= 1) return;
    // Fast at first, easing out as it reaches the edge.
    const reach = 1 - (1 - share) * (1 - share);
    g.lineStyle(look.ringWidth, toColor(look.color), 1 - share);
    g.strokeCircle(x, y, stats.pulse.radius * reach);
  }
}
