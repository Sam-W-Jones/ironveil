import type { Tuning } from '../config/tuning';
import type { Content } from '../data/content';
import type { BuildDef, PartDef } from '../data/schemas';
import type { ArmourSettings } from './armour';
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

/** The build every run starts with, unless ?build= names another. */
export const DEFAULT_BUILD_ID = 'start';

/** The part of one kind with this id: the content check makes sure there is one. */
export type PartOf<K extends PartKind> = Extract<PartDef, { slot: K }>;

/** The mech's numbers, from its parts and the rules in tuning.ts. */
export interface MechStats extends PlayerSettings {
  readonly heat: HeatSettings;
  /** The gun in each arm, or null while that arm is empty. */
  readonly guns: PerArm<GunSettings | null>;
}

/**
 * Works out the mech's numbers from what its build has fitted. It reads the
 * live content and tuning, so a change in the debug panel takes effect in
 * the next step.
 */
export function mechStats(build: Build, content: Content, tuning: Tuning): MechStats {
  const core = partOf(content, build.core, 'core');
  const legs = partOf(content, build.legs, 'legs');
  const dash: DashSettings = { ...legs.dash, bufferMs: tuning.dash.bufferMs };
  const armour: ArmourSettings = {
    pips: core.pips,
    hitInvulnMs: tuning.armour.hitInvulnMs,
    resetDelayMs: tuning.armour.resetDelayMs,
  };
  return {
    player: {
      moveSpeed: legs.moveSpeed,
      bodyRadius: tuning.player.bodyRadius,
      hitboxRadius: tuning.player.hitboxRadius,
    },
    dash,
    armour,
    heat: {
      capacity: core.heatCapacity,
      coolRate: core.coolRate,
      coolDelayMs: core.coolDelayMs,
      lockoutMs: tuning.heat.lockoutMs,
    },
    guns: { leftArm: gunOf(content, build.leftArm), rightArm: gunOf(content, build.rightArm) },
  };
}

/** The gun of the arm with this id, or null for an empty arm. */
function gunOf(content: Content, id: string | null): GunSettings | null {
  if (id === null) return null;
  const { patternId, fireRate, heatPerShot, barrelLength } = partOf(content, id, 'arm');
  return { patternId, fireRate, heatPerShot, barrelLength };
}

/** The part with this id, which must be of this kind. */
export function partOf<K extends PartKind>(content: Content, id: string, kind: K): PartOf<K> {
  const part = content.parts.get(id);
  if (!part || part.slot !== kind) throw new Error(`no ${kind} part "${id}"`);
  return part as PartOf<K>;
}

/**
 * Puts a part in a slot, or empties it. Refuses a part of the wrong kind,
 * and refuses to empty the core or legs. Returns whether the build changed.
 */
export function fitPart(
  build: Build,
  slot: SlotName,
  id: string | null,
  content: Content,
): boolean {
  if (id === null) {
    if (isRequired(slot)) return false;
  } else if (content.parts.get(id)?.slot !== SLOT_KIND[slot]) {
    return false;
  }
  if (build[slot] === id) return false;
  (build as Record<SlotName, string | null>)[slot] = id;
  return true;
}
