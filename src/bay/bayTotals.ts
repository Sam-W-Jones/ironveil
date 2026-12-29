import type { Content } from '../data/content';
import type { PartDef } from '../data/schemas';
import type { MechStats } from '../sim/build';
import { compare, deltaText, fmt, gunDps, type Change } from './bayStats';

/**
 * The six totals along the foot of the bay: the mech as it is, and as it
 * would be with the part shown fitted. Pure, like bayStats.ts.
 */

/** One total. */
export interface BayTotal {
  readonly id: 'armour' | 'damage' | 'speed' | 'heat' | 'load' | 'power';
  readonly label: string;
  /** The value shown: with the part fitted when the bay previews one, else as it is now. */
  readonly text: string;
  /** What follows the value: a unit, or the limit as "/ 12". */
  readonly unit: string;
  /** The bar as the mech is now, 0 to 1. */
  readonly share: number;
  /** The bar with the part fitted, or null when there is nothing to preview. */
  readonly afterShare: number | null;
  readonly change: Change;
  /** The difference, as text: empty when none. */
  readonly delta: string;
  /** Whether the value with the part fitted is past its limit. */
  readonly over: boolean;
}

/** A total's value and limit for one mech. `top` is the limit that fills a bar when there is none. */
interface Reading {
  readonly value: number;
  readonly limit: number | null;
}

interface Measure {
  readonly id: BayTotal['id'];
  readonly label: string;
  readonly read: (stats: MechStats, content: Content) => Reading;
  /** The value a full bar stands for, when the total has no limit. */
  readonly top?: (content: Content) => number;
  /** The unit, for a total with no limit: with one, the limit is shown instead. */
  readonly unit: string;
  /** Whether the value is shown as a whole number. */
  readonly whole?: boolean;
  /** Whether the value is past its limit. */
  readonly over: (reading: Reading) => boolean;
}

const maxOf = (content: Content, pick: (part: PartDef) => number): number =>
  Math.max(1, ...[...content.parts.values()].map(pick));

const noLimit = (): boolean => false;
const pastLimit = (r: Reading): boolean => r.limit !== null && r.value > r.limit;

const MEASURES: readonly Measure[] = [
  {
    id: 'armour',
    label: 'Armour',
    read: (stats) => ({ value: stats.armour.pips, limit: null }),
    top: (content) => maxOf(content, (p) => (p.slot === 'core' ? p.pips : 0)),
    unit: 'pips',
    over: noLimit,
  },
  {
    id: 'damage',
    label: 'Damage per second',
    read: (stats, content) => ({
      value:
        (stats.guns.leftArm ? gunDps(stats.guns.leftArm, content) : 0) +
        (stats.guns.rightArm ? gunDps(stats.guns.rightArm, content) : 0),
      limit: null,
    }),
    // Two of the strongest arm.
    top: (content) =>
      2 *
      maxOf(content, (p) =>
        p.slot === 'arm'
          ? gunDps(
              {
                patternId: p.patternId,
                fireRate: p.fireRate,
                charge: p.charge ?? null,
                single: false,
              },
              content,
            )
          : 0,
      ),
    unit: '',
    over: noLimit,
  },
  {
    id: 'speed',
    label: 'Speed',
    read: (stats) => ({ value: stats.player.moveSpeed, limit: null }),
    top: (content) => maxOf(content, (p) => (p.slot === 'legs' ? p.moveSpeed : 0)),
    unit: 'px/s',
    whole: true,
    over: noLimit,
  },
  {
    id: 'heat',
    label: 'Heat load',
    read: (stats) => ({ value: stats.budget.heatLoad, limit: stats.heat.capacity }),
    unit: '',
    // At the limit the arms can never fire: heat never cools below the load.
    over: (r) => r.limit !== null && r.value >= r.limit,
  },
  {
    id: 'load',
    label: 'Load',
    read: (stats) => ({ value: stats.budget.weight, limit: stats.budget.carry }),
    unit: '',
    over: pastLimit,
  },
  {
    id: 'power',
    label: 'Power',
    read: (stats) => ({ value: stats.budget.powerDraw, limit: stats.budget.powerSupply }),
    unit: '',
    over: pastLimit,
  },
];

/** A reading's bar: against its limit, else against `top`. */
const shareOf = (reading: Reading, top: number): number => {
  const whole = reading.limit ?? top;
  return whole > 0 ? Math.min(1, Math.max(0, reading.value / whole)) : 0;
};

/**
 * The totals for the mech `now` and, when a part is being previewed, `after`
 * it is fitted. Both come from mechStats, so they are the sim's own numbers.
 */
export function bayTotals(now: MechStats, after: MechStats | null, content: Content): BayTotal[] {
  return MEASURES.map((measure) => {
    const before = measure.read(now, content);
    const next = after ? measure.read(after, content) : before;
    const top = measure.top?.(content) ?? 1;
    const limited = next.limit !== null;
    // Against a limit, headroom is what matters, so more of it is better.
    const score = (r: Reading): number => (r.limit === null ? r.value : r.limit - r.value);
    const same = after === null || (before.value === next.value && before.limit === next.limit);
    const change = same ? 'same' : compare(score(before), score(next), true);
    // The delta follows the value; when only the limit moved, it follows the limit.
    const moved = measure.whole
      ? Math.round(next.value) - Math.round(before.value)
      : next.value - before.value;
    const limitMoved = (next.limit ?? 0) - (before.limit ?? 0);
    const delta = same ? '' : moved !== 0 ? deltaText(moved) : `${deltaText(limitMoved)} limit`;
    return {
      id: measure.id,
      label: measure.label,
      text: measure.whole ? String(Math.round(next.value)) : fmt(next.value),
      unit: limited ? `/ ${fmt(next.limit ?? 0)}` : measure.unit,
      share: shareOf(before, top),
      afterShare: same ? null : shareOf(next, top),
      change,
      delta,
      over: measure.over(next),
    };
  });
}
