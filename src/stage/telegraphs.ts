import type { Tuning } from '../config/tuning';
import { isActive, type Enemy, type EnemyWarning } from '../sim/enemies';
import { drawChanges } from './changeSigns';
import { EliteSigns } from './eliteSigns';
import { lookMaker, ringOf } from './looks';
import { markColour, type MarkLook } from './marks';
import type { Moment } from './moment';

/** How strong a warning is as it begins, as a share of what it grows to. */
const FIRST = 1 / 3;
/** How much wider than an enemy the light round it is. */
const ROUND = 1.45;

/**
 * What tells you about an enemy besides its body (plan, Phase 4): what it is
 * about to do, whether a Warden shields it, and its trait if it is an elite:
 * see eliteSigns.ts. The first two are flat light at the bullets' height,
 * drawn to the size the fight goes by, so that a lane is just as wide as what
 * will come down it. changeSigns.ts draws what an enemy is about to change.
 */
export class Telegraphs {
  private readonly looks = telegraphLooks();
  private readonly signs = new EliteSigns();

  /** Draws what belongs to one enemy, shown at (x, y). */
  draw(enemy: Enemy, x: number, y: number, moment: Moment): void {
    const { marks, tuning } = moment;
    const looks = this.looks(tuning);
    const { radius, aura } = enemy.def;
    if (!isActive(enemy, tuning.enemies)) return;
    this.signs.draw(enemy, x, y, moment);
    if (enemy.warning) this.warn(enemy, enemy.warning, x, y, moment);
    drawChanges(enemy, x, y, moment);
    if (enemy.damageShare < 1) {
      marks.onPlane(x, y, radius * ROUND, looks.shieldFill);
      marks.onPlane(x, y, radius * ROUND, ringOf(looks.shield, 2, radius * ROUND));
    }
    if (aura) {
      marks.onPlane(x, y, aura.radius, ringOf(looks.shield, 1.5, aura.radius), 0.45);
      this.linkShielded(enemy, x, y, aura.radius, moment);
    }
  }

  /** A thin line from a Warden to each enemy it shields, so you can see whom to shoot first. */
  private linkShielded(warden: Enemy, x: number, y: number, reach: number, moment: Moment): void {
    const { world, marks, tuning, alpha } = moment;
    const { shield } = this.looks(tuning);
    for (const other of world.enemies) {
      if (other.damageShare >= 1 || other === warden) continue;
      const dx = other.prevX + (other.x - other.prevX) * alpha - x;
      const dy = other.prevY + (other.y - other.prevY) * alpha - y;
      const length = Math.hypot(dx, dy);
      if (length > reach) continue;
      const angle = Math.atan2(dy, dx);
      const from = warden.def.radius;
      const to = length - other.def.radius * ROUND;
      if (to <= from) continue;
      const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
      marks.band(x + cos * from, y + sin * from, angle, to - from, 1.5, shield, 0.4);
    }
  }

  private warn(enemy: Enemy, warning: EnemyWarning, x: number, y: number, moment: Moment): void {
    const { marks, tuning } = moment;
    const { edgeWidth, fill } = tuning.telegraph;
    const { edge, light, disc } = this.looks(tuning);
    const { kind, angle, length, width, share, more = [], trail } = warning;
    const { radius } = enemy.def;
    const strength = FIRST + (1 - FIRST) * share;
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    switch (kind) {
      case 'glow': {
        // A ring that closes onto its edge: when they meet, it fires.
        const ring = radius * (2.4 - 1.4 * share);
        marks.onPlane(x, y, ring, ringOf(edge, edgeWidth, ring), strength);
        return;
      }
      case 'line': {
        const from = radius * 0.7;
        // A wider light on it closes in as the shot nears.
        const wide = width + 26 * (1 - share);
        for (const line of [warning, ...more]) {
          const [lx, ly] = [x + Math.cos(line.angle) * from, y + Math.sin(line.angle) * from];
          const long = line.length - from;
          marks.band(lx, ly, line.angle, long, Math.max(1, edgeWidth * 0.5), edge, strength);
          marks.band(lx, ly, line.angle, long, wide, light, fill * strength);
        }
        return;
      }
      case 'lane': {
        // From its edge, so that it does not hide the enemy itself.
        const [sx, sy] = [x + cos * radius, y + sin * radius];
        marks.band(sx, sy, angle, length, width, light, fill * strength);
        // It fills from the enemy outward: when it is full, it comes.
        marks.band(sx, sy, angle, length * share, width, light, fill * strength);
        const off = (width - edgeWidth) / 2;
        for (const side of [-off, off]) {
          marks.band(sx - sin * side, sy + cos * side, angle, length, edgeWidth, edge, strength);
        }
        for (let at = trail?.everyPx ?? 0; trail && at <= trail.length; at += trail.everyPx) {
          marks.onPlane(x + cos * at, y + sin * at, tuning.telegraph.trailDot, disc, strength);
        }
        // Round where it will stand when something comes back off what it hits.
        if (warning.bursts) {
          this.circle(x + cos * length, y + sin * length, radius * ROUND, share, moment);
        }
        return;
      }
      case 'stamp':
        this.circle(x, y, length, share, moment);
    }
  }

  /** A circle that will hurt: it fills from its middle, and does its harm when it is full. */
  circle(x: number, y: number, radius: number, share: number, { marks, tuning }: Moment): void {
    const { edgeWidth, fill } = tuning.telegraph;
    const { edge, disc } = this.looks(tuning);
    const strength = FIRST + (1 - FIRST) * share;
    marks.onPlane(x, y, radius, ringOf(edge, edgeWidth, radius), strength);
    marks.onPlane(x, y, radius, disc, fill * 0.6 * strength);
    marks.onPlane(x, y, radius * share, disc, fill * strength);
  }
}

/** The looks everything above is drawn in. The straight ones are bands; `ringOf` makes rings of any of them. */
interface TelegraphLooks {
  readonly edge: MarkLook;
  readonly light: MarkLook;
  readonly disc: MarkLook;
  readonly shield: MarkLook;
  readonly shieldFill: MarkLook;
}

const telegraphLooks = (): ((tuning: Tuning) => TelegraphLooks) =>
  lookMaker(
    ({ telegraph: t }) => [t.color, t.alpha, t.shieldColor].join(),
    ({ telegraph: t }) => ({
      edge: { colour: markColour(t.color, 1.5), alpha: t.alpha, soft: 0.6, light: 0.5, band: true },
      light: { colour: markColour(t.color, 0.9), alpha: 1, soft: 0.12, light: 0.7, band: true },
      disc: { colour: markColour(t.color, 0.9), alpha: 1, soft: 0.05, light: 0.7 },
      shield: {
        colour: markColour(t.shieldColor, 1.3),
        alpha: 0.8,
        soft: 0.6,
        light: 0.5,
        band: true,
      },
      shieldFill: { colour: markColour(t.shieldColor, 0.5), alpha: 0.11, soft: 0.2, light: 0.8 },
    }),
  );
