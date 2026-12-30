import type Phaser from 'phaser';
import type { Tuning } from '../config/tuning';
import { bulletPace } from '../sim/backs';
import type { MechStats } from '../sim/build';
import { bulletAfter, isPhantom } from '../sim/bullets';
import { forecast } from '../sim/scanner';
import { GEAR_SLOTS } from '../sim/slots';
import { stepsIn } from '../sim/time';
import type { World } from '../sim/world';
import { toColor } from './color';
import { LAYER } from './layers';

/**
 * What the head and back parts show: the scanner's warnings, lines on the
 * floor from each enemy along each bullet of its next volley; the paths
 * Second sight draws ahead of the bullets; and the ring of a pulse or a
 * stillness, growing from the mech and fading.
 */
export class AbilityView {
  private readonly warnings: Phaser.GameObjects.Graphics;
  private readonly ring: Phaser.GameObjects.Graphics;
  /** Where the path being drawn ends. */
  private readonly end = { x: 0, y: 0 };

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
    this.drawPaths(world, stats, tuning, alpha);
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

  /** A line from each real bullet to where it will be, `pathMs` from now, at the pace it has now. */
  private drawPaths(world: World, stats: MechStats, tuning: Tuning, alpha: number): void {
    const { sight } = stats;
    if (!sight) return;
    const g = this.warnings;
    const { enemyBullets, player } = world;
    const { count, x, y, prevX, prevY } = enemyBullets;
    const steps = stepsIn(sight.pathMs) * bulletPace(player.backs, stats.backs);
    g.lineStyle(tuning.sight.width, toColor(tuning.scanner.color), tuning.sight.alpha);
    for (let i = 0; i < count; i++) {
      if (isPhantom(enemyBullets, i)) continue;
      bulletAfter(enemyBullets, i, steps, this.end);
      const fromX = prevX[i] + (x[i] - prevX[i]) * alpha;
      const fromY = prevY[i] + (y[i] - prevY[i]) * alpha;
      g.lineBetween(fromX, fromY, this.end.x, this.end.y);
    }
  }

  /** The ring reaches its full radius as it fades out: the pulse's own, or for a stillness, past the view. */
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
    const look = tuning.pulse;
    const { stillRadius, stillMs } = tuning.veil;
    for (const slot of GEAR_SLOTS) {
      const { pulse, still } = world.player.backs[slot];
      const { pulse: settings, stillness } = stats.backs[slot];
      const [age, radius, ms] = settings
        ? [pulse.age, settings.radius, look.ringMs]
        : [stillness ? still.age : null, stillRadius, stillMs];
      if (age === null) continue;
      const share = (age + alpha) / Math.max(1, stepsIn(ms));
      if (share >= 1) continue;
      // Fast at first, easing out as it reaches the edge.
      const reach = 1 - (1 - share) * (1 - share);
      g.lineStyle(look.ringWidth, toColor(look.color), 1 - share);
      g.strokeCircle(x, y, radius * reach);
    }
  }
}
