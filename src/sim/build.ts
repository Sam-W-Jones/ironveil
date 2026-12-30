import type { Tuning } from '../config/tuning';
import type { Content } from '../data/content';
import type { BuildDef, PartDef } from '../data/schemas';
import type { ArmourSettings } from './armour';
import { budgetOf, powerLeft, speedShare, type Budget } from './budget';
import type { DashSettings } from './dash';
import type { HeatSettings } from './heat';
import {
  backStats,
  dashCharges,
  gunOf,
  headStats,
  type BackStats,
  type HeadStats,
} from './partStats';
import type { PlayerSettings } from './player';
import type { GunSettings, PerArm } from './weapon';

/**
 * The mech's build (plan, Phase 2): which part sits in each of its six
 * slots. A part's numbers live in src/data/parts.json, so the mech's speed,
 * dash, gun, heat and armour all come from the parts it has fitted, and the
 * rules no one part owns come from tuning.ts.
 */

/** The six slots, in the order the panel and the refit screen list them. */
export const SLOT_NAMES = ['core', 'legs', 'leftArm', 'rightArm', 'head', 'back'] as const;
export type SlotName = (typeof SLOT_NAMES)[number];

/** The kinds of part: both arm slots take arms. */
export type PartKind = 'core' | 'legs' | 'arm' | 'head' | 'back';

/** The kind of part each slot takes. */
export const SLOT_KIND: Readonly<Record<SlotName, PartKind>> = {
  core: 'core',
  legs: 'legs',
  leftArm: 'arm',
  rightArm: 'arm',
  head: 'head',
  back: 'back',
};

/** Whether a slot must always hold a part. A mech has no speed or heat without its core and legs. */
export const isRequired = (slot: SlotName): boolean => slot === 'core' || slot === 'legs';

/** The part id in each slot, or null where a slot is empty. */
export type Build = BuildDef['slots'];

/**
 * Which slots' parts a hit has knocked offline (see armour.ts). An offline
 * part keeps only a weak basic function, from the `offline` group in
 * tuning.ts. An empty slot is never offline.
 */
export type Offline = Readonly<Record<SlotName, boolean>>;

/** Every part working. */
export const noneOffline = (): Record<SlotName, boolean> => ({
  core: false,
  legs: false,
  leftArm: false,
  rightArm: false,
  head: false,
  back: false,
});

/** The build every run starts with, unless ?build= names another. */
export const DEFAULT_BUILD_ID = 'start';

/** The part of one kind with this id: the content check makes sure there is one. */
export type PartOf<K extends PartKind> = Extract<PartDef, { slot: K }>;

/** The mech's numbers, from its parts and the rules in tuning.ts. What the head and back give is in partStats.ts. */
export interface MechStats extends PlayerSettings, HeadStats, BackStats {
  readonly heat: HeatSettings;
  readonly aegis: BackStats['aegis'];
  /** The gun in each arm, or null while that arm is empty. */
  readonly guns: PerArm<GunSettings | null>;
  /** Power, weight and heat load: see budget.ts. */
  readonly budget: Budget;
  /** The share of the legs' speed and dash distance the weight leaves: 1 within their limit, or on steady legs. */
  readonly speedShare: number;
  /**
   * How much the build mixes phantoms into enemy fire (see phantoms.ts): what
   * every fitted part adds. It is what you carry, so an offline part adds as
   * much as a working one, as it weighs as much.
   */
  readonly exposure: number;
}

/**
 * Works out the mech's numbers from what its build has fitted, and which of
 * its parts are offline. It reads the live content and tuning, so a change
 * in the debug panel takes effect in the next step.
 *
 * An offline part keeps a weak function (plan, Phase 2): offline legs walk
 * slower and wait longer between dashes, an offline core holds less heat,
 * an offline arm fires weak single shots (see gunOf), and an offline head
 * or back does nothing. Offline parts still draw power, weigh, and add heat
 * and exposure.
 */
export function mechStats(
  build: Build,
  content: Content,
  tuning: Tuning,
  offline: Offline = noneOffline(),
): MechStats {
  const core = partOf(content, build.core, 'core');
  const legs = partOf(content, build.legs, 'legs');
  const fitted = fittedParts(build, content.parts);
  const budget = budgetOf(fitted);
  const weak = tuning.offline;
  // Weight over what the legs carry slows the walk and shortens the dash.
  const share = legs.steady ? 1 : speedShare(budget, tuning.weight);
  const head = fittedPart(content, build, 'head', offline);
  const back = fittedPart(content, build, 'back', offline);
  const dash: DashSettings = {
    ...legs.dash,
    distance: legs.dash.distance * share,
    cooldownMs: legs.dash.cooldownMs * (offline.legs ? weak.legsCooldownScale : 1),
    charges: legs.dash.charges + dashCharges(back),
    gapMs: tuning.parts.dashGapMs,
    bufferMs: tuning.dash.bufferMs,
    // Offline, it is stopped by cover like any other.
    slips: legs.dash.slips && !offline.legs,
  };
  const armour: ArmourSettings = {
    pips: core.pips,
    hitInvulnMs: tuning.armour.hitInvulnMs,
    resetDelayMs: tuning.armour.resetDelayMs,
  };
  return {
    player: {
      moveSpeed: legs.moveSpeed * share * (offline.legs ? weak.legsSpeedShare : 1),
      glide: legs.glide ?? null,
      bodyRadius: tuning.player.bodyRadius,
      hitboxRadius: tuning.player.hitboxRadius,
    },
    dash,
    armour,
    heat: {
      capacity: core.heatCapacity * (offline.core ? weak.coreHeatShare : 1),
      coolRate: core.coolRate,
      coolDelayMs: core.coolDelayMs,
      lockoutMs: tuning.heat.lockoutMs,
      restMs: tuning.heat.restMs,
      restCool: tuning.heat.restCool,
      floor: budget.heatLoad,
      // Offline too, so an offline core of this kind can still kill you.
      ...(core.heatPerPip !== undefined && { heatPerPip: core.heatPerPip }),
    },
    guns: {
      leftArm: armOf(content, build.leftArm, offline.leftArm, tuning),
      rightArm: armOf(content, build.rightArm, offline.rightArm, tuning),
    },
    budget,
    speedShare: share,
    exposure: fitted.reduce((sum, part) => sum + part.exposure, 0),
    ...headStats(head),
    ...backStats(back),
  };
}

/** The gun of the arm with this id, or null for an empty arm. */
const armOf = (content: Content, id: string | null, offline: boolean, tuning: Tuning) =>
  id === null ? null : gunOf(partOf(content, id, 'arm'), offline, tuning);

/** The working part in the head or back slot, or null when it is empty or offline. */
function fittedPart<S extends 'head' | 'back'>(
  content: Content,
  build: Build,
  slot: S,
  offline: Offline,
): PartOf<S> | null {
  const id = build[slot];
  return id === null || offline[slot] ? null : partOf(content, id, slot);
}

/** The parts a build has fitted, from the core to the back. Empty slots are left out. */
export function fittedParts(build: Build, parts: ReadonlyMap<string, PartDef>): PartDef[] {
  const fitted: PartDef[] = [];
  for (const slot of SLOT_NAMES) {
    const id = build[slot];
    if (id === null) continue;
    const part = parts.get(id);
    if (!part) throw new Error(`no part "${id}"`);
    fitted.push(part);
  }
  return fitted;
}

/** Whether a part is Veil-touched: it adds exposure to the build it is in. Loot, the bay and the codex go by this. */
export const isVeilTouched = ({ exposure }: Pick<PartDef, 'exposure'>): boolean => exposure > 0;

/** The part with this id, which must be of this kind. */
export function partOf<K extends PartKind>(content: Content, id: string, kind: K): PartOf<K> {
  const part = content.parts.get(id);
  if (!part || part.slot !== kind) throw new Error(`no ${kind} part "${id}"`);
  return part as PartOf<K>;
}

/**
 * Why a part cannot go in a slot, or null if it can:
 * - `kind`: it is not the kind of part the slot takes, or does not exist;
 * - `required`: the core and legs cannot be emptied;
 * - `power`: the build would draw more power than its core supplies.
 */
export type FitRefusal = 'kind' | 'required' | 'power';

/** Whether a part may go in a slot, emptying it when `id` is null. */
export function fitRefusal(
  build: Build,
  slot: SlotName,
  id: string | null,
  content: Content,
): FitRefusal | null {
  if (id === null) return isRequired(slot) ? 'required' : null;
  if (content.parts.get(id)?.slot !== SLOT_KIND[slot]) return 'kind';
  const after: Build = { ...build, [slot]: id };
  return powerLeft(budgetOf(fittedParts(after, content.parts))) < 0 ? 'power' : null;
}

/**
 * Puts a part in a slot, or empties it, unless fitRefusal refuses. The
 * debug panel passes `{ power: false }` to fit past the power limit, so any
 * build can be tried. Returns whether the build changed.
 */
export function fitPart(
  build: Build,
  slot: SlotName,
  id: string | null,
  content: Content,
  rules: { readonly power: boolean } = { power: true },
): boolean {
  const refusal = fitRefusal(build, slot, id, content);
  if (refusal !== null && (refusal !== 'power' || rules.power)) return false;
  if (build[slot] === id) return false;
  putPart(build, slot, id);
  return true;
}

/** Puts a part in a slot, or empties it, without asking whether it fits: see fitRefusal. */
export function putPart(build: Build, slot: SlotName, id: string | null): void {
  (build as Record<SlotName, string | null>)[slot] = id;
}
