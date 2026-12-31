import type { Content } from '../data/content';
import { isPlain } from '../data/mods';
import type { PartDef } from '../data/schemas';
import type { MechStats } from '../sim/build';
import { GEAR_SLOTS } from '../sim/slots';
import { compare, deltaText, fmt, type Change } from './bayStats';
import { armDps, gunDps } from './gunDamage';

/**
 * The totals along the foot of the bay: the mech as it is, and as it would
 * be with the part shown fitted. There are six, and exposure once there is any. Pure, like bayStats.ts.
 */

/** One total. */
export interface BayTotal {
  readonly id: 'armour' | 'damage' | 'speed' | 'heat' | 'load' | 'power' | 'exposure';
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
  /** What being over costs, in numbers: empty when it is not, or costs nothing. */
  readonly cost: string;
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
  /** The unit, for a total with no limit: with one, the limit is shown instead. `one` is what a single one is called. */
  readonly unit: string;
  readonly one?: string;
  /** Whether the value is shown as a whole number. */
  readonly whole?: boolean;
  /** Whether less of it is better. */
  readonly lowerIsBetter?: boolean;
  /** Whether it is left out while it is zero, both now and with the part fitted. */
  readonly onlyAboveZero?: boolean;
  /** Whether the value is past its limit, and it matters. */
  readonly over: (reading: Reading, stats: MechStats) => boolean;
  /** What being over costs, for a mech that is. */
  readonly cost?: (stats: MechStats) => string;
}

const maxOf = (content: Content, pick: (part: PartDef) => number): number =>
  Math.max(1, ...[...content.parts.values()].filter(isPlain).map(pick));

const noLimit = (): boolean => false;
const pastLimit = (r: Reading): boolean => r.limit !== null && r.value > r.limit;

/** What every arm together does a second. */
export const damageOf = ({ guns }: MechStats, content: Content): number =>
  GEAR_SLOTS.reduce((sum, slot) => {
    const gun = guns[slot];
    return sum + (gun ? gunDps(gun, content) : 0);
  }, 0);

const MEASURES: readonly Measure[] = [
  {
    id: 'armour',
    label: 'Armour',
    read: (stats) => ({ value: stats.armour.pips, limit: null }),
    top: (content) => maxOf(content, (p) => (p.slot === 'core' ? p.pips : 0)),
    unit: 'pips',
    one: 'pip',
    over: noLimit,
  },
  {
    id: 'damage',
    label: 'Damage per second',
    read: (stats, content) => ({
      value: damageOf(stats, content),
      limit: null,
    }),
    // Two of the strongest arm.
    top: (content) => 2 * maxOf(content, (p) => (p.slot === 'arm' ? armDps(p, content) : 0)),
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
    // At the limit each shot overheats the arms: heat never cools below the load.
    over: (r) => r.limit !== null && r.value >= r.limit,
    cost: () => 'Heat load at the limit: every shot overheats the arms',
  },
  {
    id: 'load',
    label: 'Load',
    read: (stats) => ({ value: stats.budget.weight, limit: stats.budget.carry }),
    unit: '',
    // Weight past the limit does nothing to steady legs.
    over: (r, stats) => pastLimit(r) && stats.speedShare < 1,
    cost: ({ speedShare }) => `Load over the limit: ${Math.round((1 - speedShare) * 100)}% slower`,
  },
  {
    id: 'power',
    label: 'Power',
    read: (stats) => ({ value: stats.budget.powerDraw, limit: stats.budget.powerSupply }),
    unit: '',
    over: pastLimit,
  },
  {
    id: 'exposure',
    label: 'Exposure',
    read: (stats) => ({ value: stats.exposure, limit: null }),
    unit: '',
    over: noLimit,
    top: mostExposure,
    lowerIsBetter: true,
    onlyAboveZero: true,
  },
];

/** The most exposure a mech can carry, which its bar is against: the most in each kind of slot, and arms count twice. */
function mostExposure({ parts }: Content): number {
  const most: Partial<Record<PartDef['slot'], number>> = {};
  for (const { slot, exposure } of parts.values()) {
    most[slot] = Math.max(most[slot] ?? 0, exposure);
  }
  return Object.values(most).reduce((sum, points) => sum + points, most.arm ?? 0);
}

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
  const shown = MEASURES.filter(({ onlyAboveZero, read }) => {
    if (!onlyAboveZero) return true;
    return read(now, content).value > 0 || (after !== null && read(after, content).value > 0);
  });
  return shown.map((measure) => {
    const before = measure.read(now, content);
    const next = after ? measure.read(after, content) : before;
    const top = measure.top?.(content) ?? 1;
    const limited = next.limit !== null;
    // Against a limit, headroom is what matters, so more of it is better.
    const score = (r: Reading): number => (r.limit === null ? r.value : r.limit - r.value);
    const same = after === null || (before.value === next.value && before.limit === next.limit);
    const change = same ? 'same' : compare(score(before), score(next), !measure.lowerIsBetter);
    // The delta follows the value; when only the limit moved, it follows the limit.
    const moved = measure.whole
      ? Math.round(next.value) - Math.round(before.value)
      : next.value - before.value;
    const limitMoved = (next.limit ?? 0) - (before.limit ?? 0);
    const over = measure.over(next, after ?? now);
    const delta = same ? '' : moved !== 0 ? deltaText(moved) : `${deltaText(limitMoved)} limit`;
    return {
      id: measure.id,
      label: measure.label,
      text: measure.whole ? String(Math.round(next.value)) : fmt(next.value),
      unit: limited
        ? `/ ${fmt(next.limit ?? 0)}`
        : next.value === 1
          ? (measure.one ?? measure.unit)
          : measure.unit,
      share: shareOf(before, top),
      afterShare: same ? null : shareOf(next, top),
      change,
      delta,
      over,
      cost: over ? (measure.cost?.(after ?? now) ?? '') : '',
    };
  });
}
