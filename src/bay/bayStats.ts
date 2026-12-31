import { tuning } from '../config/tuning';
import type { Content } from '../data/content';
import type { MeleeDefs } from '../data/meleeSchemas';
import { isPlain } from '../data/mods';
import type { PartDef, PatternDef } from '../data/schemas';
import { isMelee } from '../sim/meleeStats';
import { singleShot } from '../sim/patterns';
import type { GunSettings } from '../sim/weapon';
import { meleeDps, meleeReach } from './meleeDamage';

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

/** What gunDps reads of a gun. */
type Weapon = Pick<
  GunSettings,
  | 'patternId'
  | 'fireRate'
  | 'charge'
  | 'single'
  | 'sweep'
  | 'echoMs'
  | 'every'
  | 'ramp'
  | 'hand'
  | 'sink'
> &
  MeleeDefs;

/**
 * The damage an arm does a second held down, if everything hits: bullets a
 * shot, times the shots a second, times each bullet's damage. A charged arm
 * counts its full charge, one that spins up or climbs its full speed, one with
 * an echo both volleys, and one that fires something else now and then its
 * share of that. A blade counts one enemy, and a shield does none. An offline
 * arm (`single`) fires one bullet of its pattern.
 */
export function gunDps(gun: Weapon, content: Content): number {
  const rate = gun.fireRate * (gun.ramp?.rate ?? 1);
  const blow = gun.sweep ?? gun.hand ?? gun.sink?.letGo;
  if (blow) return rate * blow.damage;
  const struck = meleeDps(gun);
  if (struck !== null) return struck;
  // A full charge that fires a pattern of its own is counted by that.
  const own = shotDamage(gun, gun.charge?.full ?? gun.patternId, content);
  if (!gun.every) return rate * own;
  const { shots, patternId } = gun.every;
  return rate * (own + (shotDamage(gun, patternId, content) - own) / shots);
}

/** What one shot does with this pattern, if all of it hits. */
function shotDamage(gun: Weapon, patternId: string | undefined, content: Content): number {
  const pattern = content.patterns.get(patternId ?? '');
  if (!pattern) return 0;
  const shot = gun.single ? singleShot(pattern) : pattern;
  const bullets = shot.bulletsPerVolley * shot.volleys * (gun.echoMs === undefined ? 1 : 2);
  return bullets * bulletDamage(shot, gun.charge?.fullDamage, content);
}

/** What one bullet or shell of a pattern does to what it hits, with the burst that follows if a hit sets it off. */
function bulletDamage(pattern: PatternDef, charged: number | undefined, content: Content): number {
  const { lob, burst, burstOnHit } = pattern;
  const own = lob ? lob.landDamage : (charged ?? pattern.damage);
  const next = lob || burstOnHit ? content.patterns.get(burst ?? '') : undefined;
  if (!next) return own;
  return own + next.bulletsPerVolley * bulletDamage(next, undefined, content);
}

/** The damage a second of an arm from parts.json, working. */
export function armDps(arm: ArmPart, content: Content): number {
  const { sweep, hand, sink, fireRate, patternId, echoMs, every, ramp, charge = null } = arm;
  const struck = meleeDps(arm);
  if (struck !== null) return struck;
  const blow = sweep ?? hand ?? sink?.letGo;
  if (blow) return fireRate * (ramp?.rate ?? 1) * blow.damage;
  const gun = { patternId, fireRate, charge, echoMs, every, ramp, single: false };
  const { paint, auto } = arm;
  if (paint) {
    // A round of marking, which takes as long as its marks do, and then one shot at each.
    const missile = shotDamage(gun, patternId, content);
    return (paint.max * missile) / ((paint.max * paint.markMs) / 1000 + 1 / fireRate);
  }
  return gunDps(gun, content) * (auto?.count ?? 1);
}

/**
 * The most rows a part shows: the panel has no height for more. A part with
 * more to say leaves out its last ones, which are the weight, power and heat
 * load that the totals along the foot of the bay show anyway. Exposure stays
 * whatever goes, so you always know of it before you fit the part.
 */
export const MAX_ROWS = 5;

/** What one stat row is made of. */
interface Stat {
  readonly label: string;
  /** The value, or null for a part that has no such thing, which has no such row. */
  readonly value: (part: PartDef, content: Content) => number | null;
  /** Whether a higher value is better: weight, power draw and heat are not. */
  readonly higherIsBetter: boolean;
  /** What a part with no such row has of it, when that is not none: one dash. */
  readonly without?: number;
}

type PartOf<S extends PartDef['slot']> = Extract<PartDef, { slot: S }>;
type ArmPart = PartOf<'arm'>;

/** A stat of one kind of part. */
const stat = <S extends PartDef['slot']>(
  slot: S,
  label: string,
  higherIsBetter: boolean,
  value: (part: PartOf<S>, content: Content) => number | null | undefined,
): Stat => ({
  label,
  higherIsBetter,
  value: (part, content) =>
    part.slot === slot ? (value(part as PartOf<S>, content) ?? null) : null,
});

const POWER_DRAW: Stat = {
  label: 'Power draw',
  value: (part) => ('powerDraw' in part ? part.powerDraw : null),
  higherIsBetter: false,
};
const WEIGHT: Stat = {
  label: 'Weight',
  value: (part) => ('weight' in part ? part.weight : null),
  higherIsBetter: false,
};
/** Only a Veil-touched part has any. */
const EXPOSURE: Stat = {
  label: 'Exposure',
  value: (part) => part.exposure || null,
  higherIsBetter: false,
};
const HEAT_LOAD: Stat = {
  label: 'Heat load',
  value: (part) => part.heatLoad,
  higherIsBetter: false,
};

const seconds = (ms: number | undefined): number | null => (ms === undefined ? null : ms / 1000);
/** A share as a whole number of hundredths. */
const percent = (share: number | undefined): number | null =>
  share === undefined ? null : share * 100;

/** The pattern an arm fires, or undefined for a blade or a shield. */
const patternOf = (arm: ArmPart, { patterns }: Content) => patterns.get(arm.patternId ?? '');

/**
 * The rows for each kind of part, from the most to the least telling. A part
 * shows the first MAX_ROWS it has, exposure among them. Labels are at most 13 letters, to fit
 * their column.
 */
const STATS: Readonly<Record<PartDef['slot'], readonly Stat[]>> = {
  core: [
    stat('core', 'Armour pips', true, (p) => p.pips),
    stat('core', 'Power supply', true, (p) => p.powerSupply),
    // What only some strange cores have, so it comes before what all do.
    stat('core', 'Held to, %', false, (p) => percent(p.held?.share)),
    stat('core', 'Heat a miss', true, (p) => p.coolsByGraze?.heat),
    stat('core', 'Heat limit', true, (p) => p.heatCapacity),
    stat('core', 'Heat a pip', true, (p) => p.heatPerPip),
    stat('core', 'Cooling / s', true, (p) => p.coolRate),
    stat('core', 'Cool wait, ms', false, (p) => p.coolDelayMs),
    WEIGHT,
    EXPOSURE,
    HEAT_LOAD,
  ],
  legs: [
    stat('legs', 'Speed', true, (p) => p.moveSpeed),
    stat('legs', 'Top speed', true, (p) => p.drift?.topSpeed),
    stat('legs', 'Ram damage', true, (p) => p.drift?.ram.damage),
    stat('legs', 'Dash, px', true, (p) => p.dash.distance),
    // One is what legs have, and goes without saying.
    {
      ...stat('legs', 'Dashes', true, (p) => (p.dash.charges > 1 ? p.dash.charges : null)),
      without: 1,
    },
    stat('legs', 'Recharge, s', false, (p) => seconds(p.dash.cooldownMs)),
    stat('legs', 'Carry', true, (p) => p.carry),
    EXPOSURE,
    POWER_DRAW,
    HEAT_LOAD,
  ],
  arm: [
    stat('arm', 'Damage / s', true, (p, content) => (p.shield ? null : armDps(p, content))),
    stat('arm', 'Heat / s', false, (p) =>
      p.shield ? null : p.fireRate * (p.ramp?.rate ?? 1) * p.heatPerShot,
    ),
    stat('arm', 'Charge, s', false, (p) => seconds(p.charge?.fullMs)),
    stat('arm', 'Spin-up, s', false, (p) => seconds(p.spinUpMs)),
    stat('arm', 'Echo, s', false, (p) => seconds(p.echoMs)),
    stat('arm', 'Homing, °/s', true, (p, content) => patternOf(p, content)?.homing || null),
    stat('arm', 'Blast, px', true, (p, content) => {
      return patternOf(p, content)?.lob?.landRadius ?? p.hand?.radius ?? p.sink?.letGo.radius;
    }),
    stat('arm', 'Circling', true, (p) => p.orbit?.most),
    stat('arm', 'Draws in, px', true, (p) => p.sink?.radius),
    stat('arm', 'Holds, s', true, (p) => seconds(p.sink?.holdMs)),
    stat('arm', 'Reach, px', true, (p) => p.sweep?.radius ?? meleeReach(p)),
    stat('arm', 'Guard', true, (p) => (isMelee(p) ? tuning.guard.perArm : null)),
    stat('arm', 'Throw, px', true, (p) => p.ball?.throwRange),
    stat('arm', 'Sight, px', true, (p) => p.auto?.range),
    stat('arm', 'Shield arc, °', true, (p) => p.shield?.arcDeg),
    stat('arm', 'Heat a bullet', false, (p) => p.shield?.heatPerBullet),
    stat('arm', 'Pace, %', true, (p) => percent(p.shield?.speedShare)),
    HEAT_LOAD,
    WEIGHT,
    EXPOSURE,
    POWER_DRAW,
    // Last, so that it only takes a row a gun has no other use for.
    stat('arm', 'Pierces', true, (p, content) => patternOf(p, content)?.pierce || null),
  ],
  head: [
    stat('head', 'Warning, ms', true, (p) => (p.behaviour === 'scanner' ? p.warnMs : null)),
    stat('head', 'Homing, °/s', true, (p) => (p.behaviour === 'tracker' ? p.homing : null)),
    stat('head', 'Finds, ×', true, (p) => (p.behaviour === 'prospector' ? p.dropScale : null)),
    stat('head', 'Tier odds, ×', true, (p) => (p.behaviour === 'prospector' ? p.tierScale : null)),
    stat('head', 'Heat a kill', true, (p) => (p.behaviour === 'coolant' ? p.heatPerKill : null)),
    stat('head', 'Path, s', true, (p) => (p.behaviour === 'sight' ? p.pathMs / 1000 : null)),
    stat('head', 'Turn, °/s', true, (p) => (p.behaviour === 'guide' ? p.turnDeg : null)),
    stat('head', 'Holds', true, (p) => (p.behaviour === 'intake' ? p.holds : null)),
    stat('head', 'Reach, px', true, (p) => (p.behaviour === 'intake' ? p.radius : null)),
    POWER_DRAW,
    WEIGHT,
    EXPOSURE,
    HEAT_LOAD,
  ],
  back: [
    stat('back', 'Reach, px', true, (p) => {
      if (p.behaviour === 'rush') return p.range;
      return 'radius' in p ? p.radius : null;
    }),
    stat('back', 'Damage', true, (p) => (p.behaviour === 'vent' ? p.fullDamage : null)),
    stat('back', 'Extra dashes', true, (p) => (p.behaviour === 'jets' ? p.dashCharges : null)),
    stat('back', 'Its damage, %', true, (p) =>
      p.behaviour === 'opposite' ? percent(p.damageShare) : null,
    ),
    stat('back', 'Slows to, %', false, (p) =>
      p.behaviour === 'stillness' ? percent(p.slowShare) : null,
    ),
    stat('back', 'Lasts, s', true, (p) => {
      if (p.behaviour === 'stillness') return p.slowMs / 1000;
      return p.behaviour === 'aegis' ? p.upMs / 1000 : null;
    }),
    stat('back', 'Recharge, s', false, (p) => ('cooldownMs' in p ? p.cooldownMs / 1000 : null)),
    POWER_DRAW,
    WEIGHT,
    EXPOSURE,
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

/** The rows for `shown`, `most` at most, compared with `fitted` when that is another part of the same kind. */
export function partRows(
  shown: PartDef,
  fitted: PartDef | null,
  content: Content,
  most = MAX_ROWS,
  /** A stat the compared part lacks counts as nothing, so a gain from nothing shows. */
  fromNothing = false,
): BayRow[] {
  // A modified part is measured against the plain ones, so that its bars say what it adds.
  const peers = [...content.parts.values()].filter(
    (part) => isPlain(part) && part.slot === shown.slot,
  );
  const compared = fitted && fitted.id !== shown.id && fitted.slot === shown.slot ? fitted : null;
  const rows: BayRow[] = [];
  const has = STATS[shown.slot].filter((stat) => stat.value(shown, content) !== null);
  const room = most - (has.includes(EXPOSURE) ? 1 : 0);
  const kept = has.filter((stat) => stat !== EXPOSURE).slice(0, room);
  for (const stat of has) {
    if (stat !== EXPOSURE && !kept.includes(stat)) continue;
    const { label, value: read, higherIsBetter, without = 0 } = stat;
    const value = read(shown, content) ?? 0;
    const top = Math.max(...peers.map((part) => read(part, content) ?? 0), 0);
    const barOf = (at: number): number => (top > 0 ? Math.min(1, at / top) : 0);
    // A fitted part of another sort may have no such number to compare.
    const was = compared ? (read(compared, content) ?? (fromNothing ? without : null)) : null;
    rows.push({
      label,
      text: fmt(value),
      share: barOf(value),
      fittedShare: was === null ? null : barOf(was),
      change: was === null ? null : compare(was, value, higherIsBetter),
      delta: was === null ? '' : deltaText(value - was),
    });
  }
  return rows;
}
