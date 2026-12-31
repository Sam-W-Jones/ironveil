import type { Tuning } from '../config/tuning';
import type { Content } from '../data/content';
import type { BuildDef, PartDef } from '../data/schemas';
import type { ArmourSettings } from './armour';
import { budgetOf, powerLeft, speedShare, type Budget } from './budget';
import type { DashSettings } from './dash';
import type { GuardSettings } from './guard';
import type { DriftSettings } from './drift';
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
import { quirksOf, type Quirks } from './quirks';
import type { HeldSettings } from './sidePace';
import type { CoolsByGraze } from './graze';
import {
  GEAR_SLOTS,
  isRequired,
  perSlot,
  SLOT_NAMES,
  USUAL_KINDS,
  type GearSlot,
  type PartKind,
  type PerSlot,
  type SlotName,
} from './slots';
import type { GunSettings } from './weapon';

/**
 * The mech's build (plan, Phase 2): which part sits in each of its six
 * slots. A part's numbers live in src/data/parts.json, so the mech's speed,
 * dash, gun, heat and armour all come from the parts it has fitted, and the
 * rules no one part owns come from tuning.ts.
 */

export { isRequired, SLOT_NAMES, type PartKind, type SlotName } from './slots';

/**
 * The kind of part each slot takes in a build. Most take the usual one, but a
 * core may say otherwise. An offline core goes on taking what it takes.
 */
export function slotKinds(
  { core }: Pick<Build, 'core'>,
  parts: ReadonlyMap<string, PartDef>,
): Readonly<Record<SlotName, PartKind>> {
  const part = parts.get(core);
  return part?.slot === 'core' && part.takes ? { ...USUAL_KINDS, ...part.takes } : USUAL_KINDS;
}

/** The slots a part of this kind belongs under: those that take it, or with none, those that usually do. */
export function slotsFor(
  kind: PartKind,
  build: Pick<Build, 'core'>,
  parts: ReadonlyMap<string, PartDef>,
): SlotName[] {
  const kinds = slotKinds(build, parts);
  const takers = SLOT_NAMES.filter((slot) => kinds[slot] === kind);
  return takers.length > 0 ? takers : SLOT_NAMES.filter((slot) => USUAL_KINDS[slot] === kind);
}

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
export interface MechStats extends PlayerSettings, HeadStats {
  readonly heat: HeatSettings;
  /** The gun in each slot that holds an arm, and null for the rest. */
  readonly guns: PerSlot<GunSettings | null>;
  /** What the part in each slot that holds a working back part gives, and nothing for the rest. */
  readonly backs: PerSlot<BackStats>;
  readonly guard: GuardSettings;
  /** How the enemies' side of the room goes by you, or null with a core that leaves it alone: see sidePace.ts. */
  readonly held: HeldSettings | null;
  /** What a near miss does for the heat besides what it always does, or null: see graze.ts. */
  readonly coolsByGraze: CoolsByGraze | null;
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
  /** What the core and legs do besides their numbers: see quirks.ts. */
  readonly quirks: Quirks;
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
  const kinds = slotKinds(build, content.parts);
  const inSlot = perSlot((slot) => gearIn(content, build[slot], kinds[slot]));
  const working = (slot: GearSlot): PartDef | null => (offline[slot] ? null : inSlot[slot]);
  const dash: DashSettings = {
    ...legs.dash,
    distance: legs.dash.distance * share,
    cooldownMs: legs.dash.cooldownMs * (offline.legs ? weak.legsCooldownScale : 1),
    charges: GEAR_SLOTS.reduce((sum, slot) => sum + dashCharges(working(slot)), legs.dash.charges),
    gapMs: tuning.parts.dashGapMs,
    bufferMs: tuning.dash.bufferMs,
    // Offline, it is stopped by cover like any other.
    slips: legs.dash.slips && !offline.legs,
    ...(offline.legs && { land: undefined, ram: undefined, leaves: undefined, springs: undefined }),
    folds: legs.dash.folds && !offline.legs,
    ...(offline.legs && { aimed: undefined, skate: undefined }),
  };
  const quirks = quirksOf(core, legs, offline);
  const armour: ArmourSettings = {
    pips: core.pips,
    hitInvulnMs: tuning.armour.hitInvulnMs,
    resetDelayMs: tuning.armour.resetDelayMs,
  };
  const guns = perSlot((slot) => {
    const part = inSlot[slot];
    const gun = part?.slot === 'arm' ? gunOf(part, offline[slot], tuning) : null;
    return gun && quirks.turntable ? { ...gun, behind: true } : gun;
  });
  const melee = GEAR_SLOTS.filter((slot) => guns[slot]?.guards).length;
  const most = Math.min(tuning.guard.most, melee * tuning.guard.perArm);
  return {
    player: {
      moveSpeed: legs.moveSpeed * share * (offline.legs ? weak.legsSpeedShare : 1),
      glide: legs.glide ?? null,
      drift: driftNow(legs.drift, share, offline.legs ? weak.legsSpeedShare : null),
      bodyRadius: tuning.player.bodyRadius,
      hitboxRadius: tuning.player.hitboxRadius,
    },
    dash,
    armour,
    heat: {
      capacity: core.heatCapacity * (offline.core ? weak.coreHeatShare : 1),
      coolRate: core.coolRate,
      coolDelayMs: core.coolDelayMs,
      lockoutMs: tuning.heat.lockoutMs * (core.coolsByGraze?.lockScale ?? 1),
      restMs: tuning.heat.restMs,
      restCool: tuning.heat.restCool,
      floor: budget.heatLoad,
      // Offline too, so an offline core of this kind can still kill you.
      ...(core.heatPerPip !== undefined && { heatPerPip: core.heatPerPip }),
      ...(quirks.redline !== undefined && { holds: true }),
    },
    guns,
    guard: { arms: melee, most, rules: tuning.guard },
    backs: perSlot((slot) => backStats(working(slot))),
    held: (!offline.core && core.held) || null,
    coolsByGraze: core.coolsByGraze ?? null,
    budget,
    speedShare: share,
    exposure: fitted.reduce((sum, part) => sum + part.exposure, 0),
    quirks,
    // Only the head slot ever takes a head.
    ...headStats(working('head')),
  };
}

/** Drifting legs' numbers, with as much of their speed as the weight leaves. Offline ones are slow, and running into things with them is only that. */
function driftNow(
  drift: DriftSettings | undefined,
  share: number,
  offlineShare: number | null,
): DriftSettings | null {
  if (!drift) return null;
  const topSpeed = drift.topSpeed * share * (offlineShare ?? 1);
  if (offlineShare === null) return { ...drift, topSpeed };
  return { ...drift, topSpeed, fastShare: 1, ram: null };
}

/** The part with this id if its slot takes its kind, or null: the panel can make a build where one does not. */
function gearIn({ parts }: Content, id: string | null, kind: PartKind): PartDef | null {
  if (id === null) return null;
  const part = parts.get(id);
  if (!part) throw new Error(`no part "${id}"`);
  return part.slot === kind ? part : null;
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
  if (content.parts.get(id)?.slot !== slotKinds(build, content.parts)[slot]) return 'kind';
  const after = buildWith(build, slot, id, content);
  return powerLeft(budgetOf(fittedParts(after, content.parts))) < 0 ? 'power' : null;
}

/** The build with this part in a slot, and without whatever another core would then not take. */
export function buildWith(
  build: Build,
  slot: SlotName,
  id: string,
  content: Pick<Content, 'parts'>,
): Build {
  const after: Build = { ...build, [slot]: id };
  for (const other of misfits(after, content)) putPart(after, other, null);
  return after;
}

/** The slots that hold a part their core does not take, as after another core has gone in. */
export function misfits(build: Build, { parts }: Pick<Content, 'parts'>): GearSlot[] {
  const kinds = slotKinds(build, parts);
  return GEAR_SLOTS.filter((slot) => {
    const id = build[slot];
    return id !== null && parts.get(id)?.slot !== kinds[slot];
  });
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
  // The panel has no floor to put these on: the refit bay does, in fitSalvage.
  for (const other of misfits(build, content)) putPart(build, other, null);
  return true;
}

/** Puts a part in a slot, or empties it, without asking whether it fits: see fitRefusal. */
export function putPart(build: Build, slot: SlotName, id: string | null): void {
  (build as Record<SlotName, string | null>)[slot] = id;
}
