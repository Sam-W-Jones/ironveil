import type Phaser from 'phaser';
import type { Tuning } from '../config/tuning';
import { isActive, type Enemy } from '../sim/enemies';
import { stepsIn } from '../sim/time';
import { toColor } from './color';
import {
  burstShare,
  DeathWatch,
  flashStrength,
  mixColor,
  warningRadius,
  type Burst,
} from './effects';
import { LAYER } from './layers';

/**
 * Draws the enemies and what tells you about them, with one Graphics object
 * per layer, redrawn every frame, since there are only a few:
 *
 * - on the floor, the spawn warning: a ring round each new enemy that closes
 *   onto its edge as it warms up, so you can see when it will start to act;
 * - with the mechs, the enemies. A Husk is a round frame with its gun
 *   pointing at you. While it warms up it flashes, see-through in every other
 *   blinkMs, starting see-through. Your hit turns its body toward hitColor,
 *   fading back over hitFlashMs;
 * - over the mechs and under every bullet, a burst where one dies: a ring
 *   that grows from its edge and fades out.
 *
 * The shapes are placeholder art.
 */
export class EnemyView {
  private readonly warnings: Phaser.GameObjects.Graphics;
  private readonly bodies: Phaser.GameObjects.Graphics;
  private readonly effects: Phaser.GameObjects.Graphics;
  private readonly deaths = new DeathWatch();
  /** Death bursts still showing, oldest first. */
  private readonly bursts: Burst[] = [];

  /** Make it before the player's mech, so enemies are drawn under it. */
  constructor(scene: Phaser.Scene) {
    this.warnings = scene.add.graphics().setDepth(LAYER.floorMarks);
    this.bodies = scene.add.graphics().setDepth(LAYER.mechs);
    this.effects = scene.add.graphics().setDepth(LAYER.effects);
  }

  /** The death bursts now showing, for the test hook. */
  showing(): readonly Burst[] {
    return this.bursts;
  }

  /**
   * Places each enemy between its last two steps, by `alpha` from 0 to 1, as
   * of step `tick`, and adds a burst for each one killed since the last frame.
   */
  draw(
    enemies: readonly Enemy[],
    alpha: number,
    tick: number,
    look: Tuning['husk'],
    settings: Tuning['enemies'],
  ): void {
    this.deaths.look(enemies, (enemy) =>
      this.bursts.push({ x: enemy.x, y: enemy.y, radius: enemy.def.radius, born: tick }),
    );
    this.warnings.clear();
    this.bodies.clear();
    for (const enemy of enemies) {
      const x = enemy.prevX + (enemy.x - enemy.prevX) * alpha;
      const y = enemy.prevY + (enemy.y - enemy.prevY) * alpha;
      const warm = isActive(enemy, settings);
      if (!warm) this.drawWarning(enemy, x, y, look, settings);
      this.drawBody(enemy, x, y, warm, look);
    }
    this.drawBursts(tick, look);
  }

  private drawWarning(
    enemy: Enemy,
    x: number,
    y: number,
    look: Tuning['husk'],
    settings: Tuning['enemies'],
  ): void {
    // The Canvas renderer ignores a line width of 0 and keeps the last one.
    if (look.warningWidth <= 0) return;
    const radius = warningRadius(enemy.age, settings.warmupMs, enemy.def.radius, look.warningScale);
    this.warnings.lineStyle(look.warningWidth, toColor(look.warningColor));
    this.warnings.strokeCircle(x, y, radius);
  }

  private drawBody(enemy: Enemy, x: number, y: number, warm: boolean, look: Tuning['husk']): void {
    const g = this.bodies;
    const radius = enemy.def.radius;
    const faint = !warm && Math.floor(enemy.age / stepsIn(look.blinkMs)) % 2 === 0;
    const shade = faint ? look.warmupAlpha : 1;
    const flash = flashStrength(enemy.sinceHit, look.hitFlashMs);
    g.fillStyle(mixColor(toColor(look.bodyColor), toColor(look.hitColor), flash), shade);
    g.fillCircle(x, y, radius);
    // Inside the body's edge, so what you see is exactly what you can hit.
    if (look.edgeWidth > 0) {
      g.lineStyle(look.edgeWidth, toColor(look.edgeColor), shade);
      g.strokeCircle(x, y, Math.max(0, radius - look.edgeWidth / 2));
    }
    g.lineStyle(look.barrelWidth, toColor(look.barrelColor), shade);
    g.lineBetween(x, y, x + Math.cos(enemy.facing) * radius, y + Math.sin(enemy.facing) * radius);
  }

  /** Draws the bursts still going at step `tick`, and drops those that are over. */
  private drawBursts(tick: number, look: Tuning['husk']): void {
    const g = this.effects;
    g.clear();
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const burst = this.bursts[i];
      const share = burstShare(burst, tick, look.deathMs);
      if (share >= 1) {
        this.bursts.splice(i, 1);
        continue;
      }
      if (look.deathWidth <= 0) continue;
      g.lineStyle(look.deathWidth, toColor(look.hitColor), 1 - share);
      g.strokeCircle(burst.x, burst.y, burst.radius * (1 + (look.deathScale - 1) * share));
    }
  }
}
