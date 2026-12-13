import type { Content } from '../data/content';
import type { PartDef } from '../data/schemas';
import {
  fitRefusal,
  SLOT_NAMES,
  type Build,
  type FitRefusal,
  type MechStats,
  type Offline,
  type SlotName,
} from '../sim/build';
import { salvageById } from '../sim/salvage';
import type { World } from '../sim/world';

/**
 * What the refit screen shows, worked out from the world, and its words.
 * Nothing here draws: see schematicView.ts and RefitScene.ts.
 */

/** A build and which of its parts are offline. */
export interface Fitted {
  readonly build: Build;
  readonly offline: Offline;
}

/** What the refit screen shows at a moment. */
export interface RefitModel {
  /** The part the screen opened on. */
  readonly part: PartDef;
  /** Whether that part is offline. */
  readonly partOffline: boolean;
  /** The slot picked, or the slot the part is going into once fitted. */
  readonly selected: SlotName | null;
  /** The mech as it is before the fit. */
  readonly before: Fitted;
  /** The mech with the part in the picked slot, or null if it is not the slot's kind. */
  readonly after: Fitted | null;
  /** Why the part cannot go in each slot of the mech before the fit, or null where it can. */
  readonly refusals: Readonly<Record<SlotName, FitRefusal | null>>;
  /** True once the part is fitted, while it slides on. */
  readonly fitting: boolean;
}

/** The screen's picture of the open refit, or null while none is open. */
export function refitModel(world: World, content: Content): RefitModel | null {
  const { refit } = world;
  const part = refit && content.parts.get(refit.partId);
  if (!refit || !part) return null;
  const { build, armour } = world.player;
  const now: Fitted = { build: { ...build }, offline: { ...armour.offline } };
  const refusalsOf = (of: Build) =>
    Object.fromEntries(
      SLOT_NAMES.map((slot) => [slot, fitRefusal(of, slot, part.id, content)]),
    ) as Record<SlotName, FitRefusal | null>;
  const { ending } = refit;
  if (ending?.slot) {
    // Fitted: the mech now is the after, and the part it replaced gives the before.
    const { slot, replaced, replacedOffline } = ending;
    const before: Fitted = {
      build: { ...build, [slot]: replaced },
      offline: { ...armour.offline, [slot]: replacedOffline },
    };
    const refusals = refusalsOf(before.build);
    const partOffline = armour.offline[slot];
    return { part, partOffline, selected: slot, before, after: now, refusals, fitting: true };
  }
  const partOffline = salvageById(world.floor, refit.salvageId)?.offline ?? false;
  const { selected } = refit;
  const refusals = refusalsOf(build);
  const refusal = selected && refusals[selected];
  const after: Fitted | null =
    selected === null || refusal === 'kind' || refusal === 'required'
      ? null
      : {
          build: { ...build, [selected]: part.id },
          offline: { ...armour.offline, [selected]: partOffline },
        };
  return { part, partOffline, selected, before: now, after, refusals, fitting: false };
}

/** Each slot's name on the screen. */
export const SLOT_LABEL: Readonly<Record<SlotName, string>> = {
  core: 'core',
  legs: 'legs',
  leftArm: 'left arm',
  rightArm: 'right arm',
  head: 'head',
  back: 'back',
};

/** Why a part cannot go in a slot, in a few words. */
const REFUSAL: Readonly<Record<FitRefusal, string>> = {
  kind: 'wrong slot',
  required: 'wrong slot',
  power: 'needs more power',
};

/** A slot's box: its key and name, what it holds and whether the part fits there. */
export function slotText(
  slot: SlotName,
  fitted: Fitted,
  refusal: FitRefusal | null,
  content: Content,
): string {
  const id = fitted.build[slot];
  const name = id === null ? 'empty' : (content.parts.get(id)?.name ?? id);
  const label = `${SLOT_NAMES.indexOf(slot) + 1}  ${SLOT_LABEL[slot]}`;
  const holds = `${name}${fitted.offline[slot] && id !== null ? ', offline' : ''}`;
  return `${label}\n${holds}\n${refusal === null ? 'fits' : REFUSAL[refusal]}`;
}

/** The part's heading: its name, what kind of part it is, its tier and whether it is offline. */
export function partHeading(part: PartDef, offline: boolean): string {
  return [part.name, part.slot, part.tier, ...(offline ? ['offline'] : [])].join('  ·  ');
}

/** A number as the screen shows it: whole, or to one place. */
const shown = (value: number): string => String(Math.round(value * 10) / 10);

/** The part's numbers: what it draws and weighs, then what it does. */
export function partNumbers(part: PartDef): string {
  const load = `heat load ${shown(part.heatLoad)}`;
  const words = ((): string[] => {
    switch (part.slot) {
      case 'core':
        return [
          `power +${shown(part.powerSupply)}`,
          `weight ${shown(part.weight)}`,
          load,
          `pips ${part.pips}`,
          `heat ${shown(part.heatCapacity)}`,
          `cools ${shown(part.coolRate)}/s`,
        ];
      case 'legs':
        return [
          `power ${shown(part.powerDraw)}`,
          `carries ${shown(part.carry)}`,
          load,
          `speed ${shown(part.moveSpeed)}`,
          `dash ${shown(part.dash.distance)}`,
        ];
      case 'arm':
        return [
          `power ${shown(part.powerDraw)}`,
          `weight ${shown(part.weight)}`,
          load,
          `${shown(part.fireRate)} shots/s`,
          `heat ${shown(part.heatPerShot)} a shot`,
        ];
      case 'head':
        return [
          `power ${shown(part.powerDraw)}`,
          `weight ${shown(part.weight)}`,
          load,
          `warns ${shown(part.warnMs)} ms ahead`,
        ];
      case 'back':
        return [
          `power ${shown(part.powerDraw)}`,
          `weight ${shown(part.weight)}`,
          load,
          `reach ${shown(part.radius)}`,
          `recharge ${shown(part.cooldownMs / 1000)} s`,
        ];
    }
  })();
  return words.join('   ');
}

/** One budget bar: a value against its limit, now and after the fit. */
export interface BarView {
  readonly label: string;
  /** The value before the fit. */
  readonly now: number;
  /** The value after the fit, or the same as now with no fit to show. */
  readonly then: number;
  /** The limit after the fit, or now with no fit to show. */
  readonly limit: number;
  /** The value the bar's full length stands for. */
  readonly max: number;
  /** Whether the value after the fit is past its limit. */
  readonly over: boolean;
  /** The numbers beside the bar. */
  readonly text: string;
}

/** A budget the screen shows as a bar. */
interface Gauge {
  readonly label: string;
  readonly value: (stats: MechStats) => number;
  readonly limit: (stats: MechStats) => number;
  /** Whether the value is past its limit. */
  readonly over: (value: number, limit: number) => boolean;
  /** A few words after the numbers, about the mech after the fit. */
  readonly note?: (stats: MechStats) => string;
}

const GAUGES: readonly Gauge[] = [
  {
    label: 'power',
    value: (stats) => stats.budget.powerDraw,
    limit: (stats) => stats.budget.powerSupply,
    over: (value, limit) => value > limit,
  },
  {
    label: 'weight',
    value: (stats) => stats.budget.weight,
    limit: (stats) => stats.budget.carry,
    over: (value, limit) => value > limit,
    note: (stats) => (stats.speedShare < 1 ? `speed ${Math.round(stats.speedShare * 100)}%` : ''),
  },
  {
    label: 'heat',
    value: (stats) => stats.budget.heatLoad,
    limit: (stats) => stats.heat.capacity,
    over: (value, limit) => value >= limit,
  },
];

/**
 * The power, weight and heat bars: power drawn against the core's supply,
 * weight against what the legs carry, and the standing heat load against
 * the core's capacity. Given the mech after a fit, each shows the change.
 */
export function budgetBars(before: MechStats, after: MechStats | null): BarView[] {
  return GAUGES.map((gauge) => {
    const now = gauge.value(before);
    const nowLimit = gauge.limit(before);
    const then = after ? gauge.value(after) : now;
    const limit = after ? gauge.limit(after) : nowLimit;
    const pair = (value: number, of: number): string => `${shown(value)} / ${shown(of)}`;
    const changed = then !== now || limit !== nowLimit;
    const note = gauge.note?.(after ?? before) ?? '';
    const text = [pair(now, nowLimit), ...(changed ? ['→', pair(then, limit)] : []), note]
      .filter((word) => word !== '')
      .join('  ');
    return {
      label: gauge.label,
      now,
      then,
      limit,
      max: Math.max(1, now, nowLimit, then, limit),
      over: gauge.over(then, limit),
      text,
    };
  });
}
