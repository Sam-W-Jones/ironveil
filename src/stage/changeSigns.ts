import type { Tuning } from '../config/tuning';
import type { Enemy } from '../sim/enemies';
import { isSecond, pairDefOf, partnerOf, swapShare } from '../sim/pair';
import { spreadOffset } from '../sim/patterns';
import { backShare, turnRateOf } from '../sim/turning';
import { lookMaker, ringOf } from './looks';
import { markColour, type MarkLook } from './marks';
import type { Moment } from './moment';

/**
 * The signs that an enemy is about to change what it does (plan, Phase 10),
 * in the light of every warning: that one which turns by itself will turn
 * back, and that a pair will change places. A pair that runs across to do it
 * shows two lanes instead, as any charge does: see telegraphs.ts.
 */

/** Draws what an enemy shown at (x, y) is about to change, if anything. */
export function drawChanges(enemy: Enemy, x: number, y: number, moment: Moment): void {
  const back = backShare(enemy);
  if (back !== null) turnBack(enemy, x, y, back, moment);
  const swap = isSecond(enemy) || pairDefOf(enemy)?.cross ? null : swapShare(enemy);
  if (swap !== null) changePlaces(enemy, x, y, swap, moment);
}

/** How strong a sign is as it begins, as a share of what it grows to. */
const FIRST = 0.4;

const looks = lookMaker(
  ({ telegraph: t }: Tuning) => [t.color, t.alpha].join(),
  ({ telegraph: t }): Record<'line' | 'dot', MarkLook> => ({
    line: { colour: markColour(t.color, 1.5), alpha: t.alpha, soft: 0.6, light: 0.5, band: true },
    dot: { colour: markColour(t.color, 1.3), alpha: t.alpha, soft: 0.3, light: 0.6 },
  }),
);

/**
 * From each stream, arrows that grow round the way it will go next. They
 * start on its bullets, which trail behind as it turns, and are as long as
 * it gets in the first `turnSignMs` after it has turned.
 */
function turnBack(enemy: Enemy, x: number, y: number, share: number, moment: Moment): void {
  const { marks, tuning } = moment;
  const { edgeWidth, turnSignMs, turnSignReach } = tuning.telegraph;
  const { line } = looks(tuning);
  const way = -enemy.turn;
  const rate = turnRateOf(enemy);
  const grown = Math.max(0.02, (share * rate * turnSignMs) / 1000);
  const speed = enemy.emitter.pattern?.speed ?? Infinity;
  const strength = FIRST + (1 - FIRST) * share;
  for (const from of streamsOf(enemy)) {
    for (const out of [1 / 3, 2 / 3, 1]) {
      const radius = enemy.def.radius + (turnSignReach - enemy.def.radius) * out;
      const start = from + (way * rate * (radius - enemy.def.radius)) / speed;
      const middle = start + (way * grown) / 2;
      const ring = ringOf(line, edgeWidth * 1.5, radius);
      marks.arc(x, y, middle, grown / 2, radius, ring, strength);
      // The head of the arrow: two strokes back from its tip.
      const tip = start + way * grown;
      const [tx, ty] = [x + Math.cos(tip) * radius, y + Math.sin(tip) * radius];
      for (const side of [-1, 1]) {
        const stroke = tip - (way * Math.PI) / 2 + side * 0.6;
        marks.band(tx, ty, stroke, 13, edgeWidth * 1.5, line, strength);
      }
    }
  }
}

/** The way each of the streams it is firing goes, or straight ahead when it fires none. */
function streamsOf({ facing, emitter: { pattern } }: Enemy): number[] {
  if (!pattern || pattern.aim !== 'fixed') return [facing];
  return Array.from(
    { length: pattern.bulletsPerVolley },
    (_, i) => facing + spreadOffset(pattern, i),
  );
}

/** A line between the two, and a light that goes along it from each to the other. */
function changePlaces(first: Enemy, x: number, y: number, share: number, moment: Moment): void {
  const { world, marks, tuning, alpha } = moment;
  const second = partnerOf(first, world.enemies);
  if (!second) return;
  const { line, dot } = looks(tuning);
  const { edgeWidth, swapDot } = tuning.telegraph;
  const dx = second.prevX + (second.x - second.prevX) * alpha - x;
  const dy = second.prevY + (second.y - second.prevY) * alpha - y;
  const angle = Math.atan2(dy, dx);
  const edge = first.def.radius;
  const length = Math.hypot(dx, dy) - 2 * edge;
  const strength = FIRST + (1 - FIRST) * share;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  if (length > 0) {
    marks.band(x + cos * edge, y + sin * edge, angle, length, edgeWidth, line, strength * 0.6);
  }
  for (const way of [share, 1 - share]) {
    marks.onPlane(x + dx * way, y + dy * way, swapDot, dot, strength);
  }
  for (const [px, py] of [
    [x, y],
    [x + dx, y + dy],
  ]) {
    // It opens, where the ring of an attack closes.
    const ring = edge * (1.4 + 0.9 * share);
    marks.onPlane(px, py, ring, ringOf(line, edgeWidth, ring), strength);
  }
}
