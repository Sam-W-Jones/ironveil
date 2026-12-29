import type { Content } from '../data/content';
import type { PartDef } from '../data/schemas';
import type { GunSettings } from '../sim/weapon';

/**
 * The numbers the bay shows for a part, and how it compares them. Pure: the
 * words around them are in bayInfo.ts.
 */

/** Whether a change is for the better. */
export type Change = 'better' | 'worse' | 'same';

/** A number as the bay shows it: whole, or to one place. */
export function fmt(value: number): string {
  return String(Math.round(value * 10) / 10);
}

/** The change in a value as the delta column shows it: "+6", "−2", or "" for no change. */
export function deltaText(change: number): string {
  const rounded = Math.round(Math.abs(change) * 10) / 10;
  if (rounded === 0) return '';
  return `${change > 0 ? '+' : '−'}${fmt(rounded)}`;
}

/** Whether `after` is better than `now`, given which way is better. */
export function compare(now: number, after: number, higherIsBetter: boolean): Change {
  const gain = (after - now) * (higherIsBetter ? 1 : -1);
  if (Math.abs(after - now) < 0.05) return 'same';
  return gain > 0 ? 'better' : 'worse';
}

/**
 * The damage a gun does a second held down: bullets a shot, times the shots
 * a second, times each bullet's damage. A charged arm counts its full charge.
 * An offline arm (`single`) fires one bullet of its pattern.
 */
export function gunDps(
  gun: Pick<GunSettings, 'patternId' | 'fireRate' | 'charge' | 'single'>,
  content: Content,
): number {
  const pattern = content.patterns.get(gun.patternId);
  if (!pattern) return 0;
  const bullets = gun.single ? 1 : pattern.bulletsPerVolley * pattern.volleys;
  const damage = gun.charge ? gun.charge.fullDamage : pattern.damage;
  return gun.fireRate * bullets * damage;
}

/** What one stat row is made of. */
interface Stat {
  readonly label: string;
  readonly value: (part: PartDef, content: Content) => number;
  /** Whether a higher value is better: weight, power draw and heat are not. */
  readonly higherIsBetter: boolean;
}

const HEAT_LOAD: Stat = {
  label: 'Heat load',
  value: (part) => part.heatLoad,
  higherIsBetter: false,
};

/** The power a part draws, or the core's supply. */
const draw = (part: PartDef): number => ('powerDraw' in part ? part.powerDraw : 0);
const weightOf = (part: PartDef): number => ('weight' in part ? part.weight : 0);

const POWER_DRAW: Stat = { label: 'Power draw', value: draw, higherIsBetter: false };
const WEIGHT: Stat = { label: 'Weight', value: weightOf, higherIsBetter: false };

/** The rows for each kind of part, from the most to the least telling. */
const STATS: Readonly<Record<PartDef['slot'], readonly Stat[]>> = {
  core: [
    { label: 'Armour pips', value: (p) => (p.slot === 'core' ? p.pips : 0), higherIsBetter: true },
    {
      label: 'Power supply',
      value: (p) => (p.slot === 'core' ? p.powerSupply : 0),
      higherIsBetter: true,
    },
    {
      label: 'Heat limit',
      value: (p) => (p.slot === 'core' ? p.heatCapacity : 0),
      higherIsBetter: true,
    },
    {
      label: 'Cooling / s',
      value: (p) => (p.slot === 'core' ? p.coolRate : 0),
      higherIsBetter: true,
    },
    WEIGHT,
  ],
  legs: [
    { label: 'Speed', value: (p) => (p.slot === 'legs' ? p.moveSpeed : 0), higherIsBetter: true },
    {
      label: 'Dash, px',
      value: (p) => (p.slot === 'legs' ? p.dash.distance : 0),
      higherIsBetter: true,
    },
    { label: 'Carry', value: (p) => (p.slot === 'legs' ? p.carry : 0), higherIsBetter: true },
    POWER_DRAW,
    HEAT_LOAD,
  ],
  arm: [
    {
      label: 'Damage / s',
      value: (p, content) =>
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
      higherIsBetter: true,
    },
    {
      label: 'Heat / s',
      value: (p) => (p.slot === 'arm' ? p.fireRate * p.heatPerShot : 0),
      higherIsBetter: false,
    },
    HEAT_LOAD,
    WEIGHT,
    POWER_DRAW,
  ],
  head: [
    {
      label: 'Warning, ms',
      value: (p) => (p.slot === 'head' ? p.warnMs : 0),
      higherIsBetter: true,
    },
    POWER_DRAW,
    WEIGHT,
    HEAT_LOAD,
  ],
  back: [
    { label: 'Reach, px', value: (p) => (p.slot === 'back' ? p.radius : 0), higherIsBetter: true },
    {
      label: 'Recharge, s',
      value: (p) => (p.slot === 'back' ? p.cooldownMs / 1000 : 0),
      higherIsBetter: false,
    },
    POWER_DRAW,
    WEIGHT,
    HEAT_LOAD,
  ],
};

/** One stat row of the part panel. */
export interface BayRow {
  readonly label: string;
  /** The value, as text. */
  readonly text: string;
  /** The bar's length, 0 to 1: the value against the highest of its kind in the content. */
  readonly share: number;
  /** The fitted part's bar, when another part is shown and the fitted one has this stat. */
  readonly fittedShare: number | null;
  /** How the shown part compares with the fitted one, or null with nothing to compare. */
  readonly change: Change | null;
  /** The difference from the fitted part, as text: empty when none. */
  readonly delta: string;
}

/** The rows for `shown`, compared with `fitted` when that is another part of the same kind. */
export function partRows(shown: PartDef, fitted: PartDef | null, content: Content): BayRow[] {
  const peers = [...content.parts.values()].filter((part) => part.slot === shown.slot);
  const compared = fitted && fitted.id !== shown.id && fitted.slot === shown.slot ? fitted : null;
  return STATS[shown.slot].map((stat) => {
    const top = Math.max(...peers.map((part) => stat.value(part, content)), 0);
    const barOf = (value: number): number => (top > 0 ? Math.min(1, value / top) : 0);
    const value = stat.value(shown, content);
    if (!compared) {
      return {
        label: stat.label,
        text: fmt(value),
        share: barOf(value),
        fittedShare: null,
        change: null,
        delta: '',
      };
    }
    const was = stat.value(compared, content);
    return {
      label: stat.label,
      text: fmt(value),
      share: barOf(value),
      fittedShare: barOf(was),
      change: compare(was, value, stat.higherIsBetter),
      delta: deltaText(value - was),
    };
  });
}
