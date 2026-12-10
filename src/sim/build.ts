import type { Tuning } from '../config/tuning';
import type { Content } from '../data/content';
import type { BuildDef, PartDef } from '../data/schemas';
import type { ArmourSettings } from './armour';
import { budgetOf, powerLeft, speedShare, type Budget } from './budget';
import type { PulseSettings } from './pulse';
import type { DashSettings } from './dash';
import type { HeatSettings } from './heat';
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

/** The mech's numbers, from its parts and the rules in tuning.ts. */
export interface MechStats extends PlayerSettings {
  readonly heat: HeatSettings;
  /** The gun in each arm, or null while that arm is empty. */
  readonly guns: PerArm<GunSettings | null>;
  /** Power, weight and heat load: see budget.ts. */
  readonly budget: Budget;
  /** The share of the legs' speed and dash distance the weight leaves: 1 within their limit. */
  readonly speedShare: number;
  /** The head's scanner, or null without one. */
  readonly scanner: { readonly warnMs: number } | null;
  /** The back part's pulse, or null without one. */
  readonly pulse: PulseSettings | null;
}

/**
 * Works out the mech's numbers from what its build has fitted, and which of
 * its parts are offline. It reads the live content and tuning, so a change
 * in the debug panel takes effect in the next step.
 *
 * An offline part keeps a weak function (plan, Phase 2): offline legs walk
 * slower and wait longer between dashes, an offline core holds less heat,
 * an offline arm fires weak single shots (see gunOf), and an offline head
 * or back does nothing. Offline parts still draw power, weigh and add heat.
 */
export function mechStats(
  build: Build,
  content: Content,
  tuning: Tuning,
  offline: Offline = noneOffline(),
): MechStats {
  const core = partOf(content, build.core, 'core');
  const legs = partOf(content, build.legs, 'legs');
  const budget = budgetOf(fittedParts(build, content.parts));
  const weak = tuning.offline;
  // Weight over what the legs carry slows the walk and shortens the dash.
  const share = speedShare(budget, tuning.weight);
  const dash: DashSettings = {
    ...legs.dash,
    distance: legs.dash.distance * share,
    cooldownMs: legs.dash.cooldownMs * (offline.legs ? weak.legsCooldownScale : 1),
    bufferMs: tuning.dash.bufferMs,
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
      floor: budget.heatLoad,
    },
    guns: {
      leftArm: gunOf(content, build.leftArm, offline.leftArm ? weak : null),
      rightArm: gunOf(content, build.rightArm, offline.rightArm ? weak : null),
    },
    budget,
    speedShare: share,
    scanner:
      build.head === null || offline.head
        ? null
        : { warnMs: partOf(content, build.head, 'head').warnMs },
    pulse: offline.back ? null : pulseOf(content, build.back),
  };
}

/** The pulse of the back part with this id, or null for none. */
function pulseOf(content: Content, id: string | null): PulseSettings | null {
  if (id === null) return null;
  const { radius, cooldownMs } = partOf(content, id, 'back');
  return { radius, cooldownMs };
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

/**
 * The gun of the arm with this id, or null for an empty arm. Offline, given
 * `weak`, it fires a single bullet of its pattern each shot, uncharged, no
 * faster and no hotter than `weak` allows.
 */
function gunOf(
  content: Content,
  id: string | null,
  weak: Tuning['offline'] | null,
): GunSettings | null {
  if (id === null) return null;
  const { patternId, fireRate, heatPerShot, barrelLength, charge } = partOf(content, id, 'arm');
  const gun: GunSettings = weak
    ? {
        patternId,
        fireRate: Math.min(fireRate, weak.armFireRate),
        heatPerShot: Math.min(heatPerShot, weak.armHeat),
        barrelLength,
        charge: null,
        single: true,
      }
    : { patternId, fireRate, heatPerShot, barrelLength, charge: charge ?? null, single: false };
  return gun;
}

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
