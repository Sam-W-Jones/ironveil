import { Vector3 } from 'three';
import type { Point } from '../data/schemas';
import { burningShare } from '../sim/burn';
import { crossing } from '../sim/crossing';
import { isTarget, type Enemy } from '../sim/enemy';
import type { EnemyBody } from './enemyBody';
import { closed } from './footwork';
import { frameLooks } from './frameLooks';
import { UP } from './mechShow';
import type { Moment } from './moment';
import { place } from './space';

const at = new Vector3();

/** How hot one stands in burning floor, or where two beams cross. */
const IN_FIRE = 0.65;
const IN_CROSSING = 1;
/** Less than this is not seen. */
const COLD = 0.02;

/**
 * The heat of an enemy that burns (Phase 12), whatever of yours burns it: a
 * beam that stays on it, floor alight under it, or two beams that cross in it.
 * Light breaks out of its seams, and flames stand on it, taller the longer it
 * has burnt. All in your bullets' colour, since its own lamps are what warn.
 */
export class BurnGlow {
  private readonly looks = frameLooks();
  /** How hot each still is. */
  private readonly heats = new WeakMap<Enemy, number>();
  private cross: (Point & { readonly radius: number }) | null = null;

  /** Draws every flame. Call it before any warning is drawn, so that no flame lies over one. */
  begin(moment: Moment): void {
    const { world, stats, tuning, alpha, dt } = moment;
    const cross = crossing(world, stats);
    const radius = cross ? (stats.guns[cross.slots[0]]?.crosses?.radius ?? 0) : 0;
    this.cross = cross && { ...cross.at, radius };
    for (const enemy of world.enemies) {
      const was = this.heats.get(enemy) ?? 0;
      const wanted = this.heatOf(enemy, moment);
      if (wanted === 0 && was === 0) continue;
      // It catches at once, and cools slowly.
      const eased = closed(dt, (wanted > was ? 60 : tuning.gear.burnFadeMs) / 1000);
      const heat = was + (wanted - was) * eased;
      this.heats.set(enemy, heat < COLD ? 0 : heat);
      if (heat < COLD) continue;
      const x = enemy.prevX + (enemy.x - enemy.prevX) * alpha;
      const y = enemy.prevY + (enemy.y - enemy.prevY) * alpha;
      this.flames(enemy, heat, x, y, moment);
    }
  }

  /** Lights the seams of one enemy's body. A body starts with none lit. */
  show(enemy: Enemy, { skins }: EnemyBody, { tuning }: Moment): void {
    const heat = this.heats.get(enemy);
    if (heat === undefined) return;
    for (const skin of skins) {
      skin.setSeamColour(tuning.bullets.playerColor, 0.8 + 1.4 * heat);
      skin.seams = 0.9 * Math.sqrt(heat);
    }
  }

  private heatOf(enemy: Enemy, { world, tuning }: Moment): number {
    if (!isTarget(enemy, tuning.enemies)) return 0;
    const { radius: own, flies } = enemy.def;
    let heat = burningShare(enemy, tuning.enemies);
    const near = (p: Point & { readonly radius: number }): boolean =>
      Math.hypot(enemy.x - p.x, enemy.y - p.y) < p.radius + own;
    // A flier is over it.
    if (!flies && world.fires.some(near)) heat = Math.max(heat, IN_FIRE);
    if (this.cross && near(this.cross)) heat = Math.max(heat, IN_CROSSING);
    return heat;
  }

  /** Tongues that stand round its middle, each at a pace of its own, over a pool of their light. */
  private flames(enemy: Enemy, heat: number, x: number, y: number, moment: Moment): void {
    const { marks, tuning, space, time } = moment;
    const { flame, light, tongue } = this.looks(tuning);
    const { radius } = enemy.def;
    marks.light(x, y, radius * 3.2, light, heat);
    place(at, space, x, y, space.plane);
    marks.inAir(at, radius * (1.1 + 0.5 * heat), flame, 0.3 * heat);
    const count = Math.min(7, 3 + Math.round(radius / 12));
    for (let k = 0; k < count; k++) {
      const turn = (k / count) * Math.PI * 2 + enemy.id;
      const beat = 0.75 + 0.25 * Math.sin(time * (17 + 3 * (k % 3)) + k * 2.4);
      const tall = (tuning.gear.burnFlame * (0.35 + 0.65 * heat) + radius * 0.5) * beat;
      const out = radius * 0.6;
      place(at, space, x + Math.cos(turn) * out, y + Math.sin(turn) * out, space.plane * 0.7);
      marks.jet(at, UP, tall, 7 + radius * 0.35, tongue, 0.35 + 0.6 * heat);
    }
  }
}
