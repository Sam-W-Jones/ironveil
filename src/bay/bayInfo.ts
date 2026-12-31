import type { Content } from '../data/content';
import { TierSchema, type PartDef } from '../data/schemas';
import {
  fitRefusal,
  isRequired,
  mechStats,
  type MechStats,
  SLOT_NAMES,
  type Build,
  type SlotName,
} from '../sim/build';
import { partsFor } from '../sim/refit';
import { salvageById } from '../sim/salvage';
import type { World } from '../sim/world';
import { partRows, type BayRow } from './bayStats';
import { GEAR_SLOTS } from '../sim/slots';
import { bayPairs, type BayPairs } from './pairsInfo';
import { bayTotals, damageOf, type BayTotal } from './bayTotals';
import { askedPart, bayName, bayWorks, needsPower, statsWith, type BayWorks } from './worksInfo';

/**
 * Everything the refit bay shows, worked out from the world as plain data
 * and strings. Nothing here draws: see bayView.ts. Numbers come from the
 * parts and the sim's own rules, so the bay never disagrees with the game.
 */

export type { BayRow } from './bayStats';
export type { BayTotal } from './bayTotals';
export type { Change } from './bayStats';

/** Each slot's name in the bay. */
export const SLOT_LABEL: Readonly<Record<SlotName, string>> = {
  core: 'Core',
  legs: 'Legs',
  leftArm: 'Left arm',
  rightArm: 'Right arm',
  head: 'Head',
  back: 'Back',
};

/** The tiers a part can be, in the order the content lists them. */
export const TIERS: readonly string[] = TierSchema.options;

/** The word for a tier on the screen. */
export const tierLabel = (tier: string): string => tier.charAt(0).toUpperCase() + tier.slice(1);

/** What each tier means, in a line: said where a part's tier is named, in the bay and the codex. */
export const TIER_LINES: Readonly<Record<string, string>> = {
  civil: 'Plain parts, the commonest early on.',
  military: 'Stronger parts, commoner in later sectors.',
  prototype: 'Rare parts with unusual powers, often costly.',
  veil: 'Strong, and adds exposure: phantom bullets.',
};

/** A tier's line, or nothing for a tier the content has added and not yet explained. */
export const tierLine = (tier: string): string => TIER_LINES[tier] ?? '';

/** One slot in the list on the left. */
export interface BaySlot {
  readonly slot: SlotName;
  /** The key that picks it, 1 to 6. */
  readonly key: number;
  readonly label: string;
  /** The fitted part's name, or "Empty". */
  readonly part: string;
  /** Whether the fitted part has a modifier. */
  readonly modified: boolean;
  /** Whether it has an upgrade. */
  readonly upgraded: boolean;
  /** Whether the fitted part is offline. */
  readonly offline: boolean;
  readonly selected: boolean;
  /** How many parts on the floor it lists: those that could go in it, and any that no slot takes. */
  readonly onFloor: number;
  /** How many of those are a salvage bay's offers. */
  readonly offered: number;
}

/** The part the panel shows. */
export interface BayShown {
  readonly partId: string;
  readonly name: string;
  /** The tier, as the schema names it. */
  readonly tier: string;
  readonly offline: boolean;
  /** One plain line on what it does. */
  readonly description: string;
  /** Where it is in the list for the slot, such as "02 / 03". */
  readonly position: string;
  /** Its place in that list, from 1. */
  readonly index: number;
  readonly total: number;
  /** Whether it is the part fitted in the slot. */
  readonly fitted: boolean;
  /** Whether it is one of a salvage bay's offers. */
  readonly offer: boolean;
  /** What its tier means, in a line. */
  readonly tierLine: string;
  /** Its modifier's name and what it does, or null for a part that has none. */
  readonly mod: { readonly name: string; readonly line: string } | null;
  /** Whether it has an upgrade. The works say which. */
  readonly upgraded: boolean;
  /**
   * What the modifier changes, against the plain part it was made from, when
   * that is not the part fitted (which the rows already compare it with).
   */
  readonly vsPlain: string;
}

/** The equip button. */
export interface BayAction {
  readonly label: 'EQUIP' | 'EQUIPPED';
  readonly enabled: boolean;
  /** A short line under the button: what doing it will do. */
  readonly note: string;
  /** Whether it is refused. */
  readonly refused: boolean;
  /** Why it is refused, in a row of its own: empty when it is not. */
  readonly refusal: string;
}

export interface BayModel {
  readonly slots: readonly BaySlot[];
  readonly selected: SlotName;
  readonly selectedLabel: string;
  /** Every tier the content has, for the tier row. */
  readonly tiers: readonly { readonly id: string; readonly label: string }[];
  /** The part shown, or null for an empty slot with nothing on the floor for it. */
  readonly shown: BayShown | null;
  readonly rows: readonly BayRow[];
  readonly action: BayAction;
  readonly canRemove: boolean;
  /** The scrap you have and what it can do for the part shown, or null outside a run. */
  readonly works: BayWorks | null;
  /** What goes with what: see pairsInfo.ts. */
  readonly pairs: BayPairs;
  /** "Take one of three" in a room that still has its offers, else empty. */
  readonly offers: string;
  /** Exactly six. */
  readonly totals: readonly BayTotal[];
}

/**
 * Whether the part fitted in `slot` can be taken out: the core and legs must
 * stay, and an empty slot has nothing to take. This is removePart's rule.
 */
export const canRemove = (build: Build, slot: SlotName): boolean =>
  build[slot] !== null && !isRequired(slot);

/**
 * Whether a mech could not hurt anything. A vent hurts by the heat you hold,
 * which takes a gun to make, or a shield that takes heat from what it stops.
 */
function isUnarmed(stats: MechStats, content: Content): boolean {
  const vents =
    GEAR_SLOTS.some((slot) => stats.backs[slot].vent !== null) &&
    GEAR_SLOTS.some((slot) => stats.guns[slot]?.shield !== undefined);
  return damageOf(stats, content) === 0 && !vents;
}

const NONE: ReadonlySet<string> = new Set();

const COUNT_WORDS = ['none', 'one', 'two', 'three', 'four', 'five', 'six'];

/** What is said of a room's offers, by how many are left. They are all taken away when one is fitted. */
const offersLine = (count: number): string => {
  if (count < 2) return count === 0 ? '' : 'Take the part on offer';
  return `Take one of ${COUNT_WORDS[count] ?? count}`;
};

const two = (n: number): string => String(n).padStart(2, '0');

/** A part's modifier, with what it does in a line. */
function modOf(part: PartDef, content: Content): BayShown['mod'] {
  const mod = part.mod === undefined ? undefined : content.mods.get(part.mod);
  return mod ? { name: mod.name, line: mod.line } : null;
}

/** The most changes the line against the plain part names. */
const MOST_VS = 3;

/** What a modified part changes from the plain part it was made from, as a line: empty for a plain part or when the plain part is the one fitted. */
function againstPlain(shown: PartDef, fitted: PartDef | null, content: Content): string {
  const plain = shown.base === undefined ? undefined : content.parts.get(shown.base);
  if (!plain || fitted?.id === plain.id) return '';
  const changes = partRows(shown, plain, content, Infinity, true)
    .filter(({ delta }) => delta !== '')
    .slice(0, MOST_VS)
    .map(({ label, delta }) => `${label} ${delta}`);
  return changes.length === 0
    ? ''
    : `Against the plain ${plain.name.toLowerCase()}: ${changes.join('  ·  ')}`;
}

/**
 * The bay's picture of the open refit, or null while none is open. `known` is
 * the couplings you had made before this visit.
 */
export function bayModel(
  world: World,
  content: Content,
  known: ReadonlySet<string> = NONE,
): BayModel | null {
  const { refit } = world;
  if (!refit) return null;
  const { build, armour } = world.player;
  const { selected } = refit;
  const parts = content.parts;
  const fittedId = build[selected];
  const fitted = fittedId === null ? null : (parts.get(fittedId) ?? null);
  const floor = partsFor(world, selected);
  const item = refit.salvageId === null ? undefined : salvageById(world.floor, refit.salvageId);

  // The list the bay browses: the fitted part, then those on the floor.
  const total = floor.length + (fitted ? 1 : 0);
  const shownPart: PartDef | null = item ? (parts.get(item.partId) ?? null) : fitted;
  const isFitted = !item && fitted !== null;
  const offline = item ? item.offline : fitted !== null && armour.offline[selected];
  const slotIndex = item ? floor.findIndex((it) => it.id === item.id) + (fitted ? 1 : 0) : 0;
  const index = shownPart ? slotIndex + 1 : 0;

  const slots = SLOT_NAMES.map((slot, i): BaySlot => {
    const id = build[slot];
    const part = parts.get(id ?? '');
    return {
      slot,
      key: i + 1,
      label: SLOT_LABEL[slot],
      part: part ? bayName(part, world) : (id ?? 'Empty'),
      modified: part?.mod !== undefined,
      upgraded: part?.upgrade !== undefined,
      offline: id !== null && armour.offline[slot],
      selected: slot === selected,
      onFloor: partsFor(world, slot).length,
      offered: partsFor(world, slot).filter((it) => it.offer).length,
    };
  });

  const shown: BayShown | null = shownPart && {
    partId: shownPart.id,
    name: bayName(shownPart, world),
    tier: shownPart.tier,
    offline,
    description: shownPart.description,
    position: `${two(index)} / ${two(total)}`,
    index,
    total,
    fitted: isFitted,
    offer: item?.offer === true,
    tierLine: tierLine(shownPart.tier),
    mod: modOf(shownPart, content),
    upgraded: shownPart.upgrade !== undefined,
    vsPlain: shownPart.id === fitted?.id ? '' : againstPlain(shownPart, fitted, content),
  };

  // The mech with the part shown fitted, even if the power will not allow it, so the bay can show why.
  // Once an upgrade is asked for, the numbers are what it would make of them.
  const asked = askedPart(world, refit);
  const now = mechStats(build, content, world.tuning, armour.offline);
  // One that no slot takes would leave the mech as it is.
  const goes = shownPart && fitRefusal(build, selected, shownPart.id, content) !== 'kind';
  const next = !goes ? null : (asked ?? (isFitted ? null : shownPart));
  const preview = next && statsWith(world, selected, next.id, offline);

  return {
    slots,
    selected,
    selectedLabel: SLOT_LABEL[selected],
    tiers: TIERS.map((id) => ({ id, label: tierLabel(id) })),
    shown,
    rows: asked
      ? partRows(asked, shownPart, content)
      : shownPart
        ? partRows(shownPart, fitted, content)
        : [],
    action: noteUnarmed(
      actionFor(
        world,
        content,
        selected,
        shownPart,
        isFitted,
        offline,
        fitted,
        item?.offer ? world.floor.items.filter((it) => it.offer).length : 0,
      ),
      isUnarmed(now, content),
      preview && isUnarmed(preview, content),
    ),
    // The simulation takes it off only while it is the part shown.
    canRemove: isFitted && canRemove(build, selected),
    works: bayWorks(world, refit),
    pairs: bayPairs(world, refit, asked ?? shownPart, now, known),
    offers: offersLine(world.floor.items.filter((it) => it.offer).length),
    totals: bayTotals(now, preview, content),
  };
}

/**
 * Says so where the mech could not hurt anything, as it is or with the part
 * shown fitted (null for none): the next fight's doors stay shut until it is won.
 */
function noteUnarmed(action: BayAction, now: boolean, then: boolean | null): BayAction {
  // A gun you take off is the part shown next, and must not hide that it is off.
  const words = (then ?? now) ? 'No weapon' : now ? 'No weapon fitted' : '';
  if (action.refused || !words) return action;
  return { ...action, note: [action.note, words].filter(Boolean).join('  ·  ') };
}

/** The equip button for the part shown. */
function actionFor(
  world: World,
  content: Content,
  selected: SlotName,
  shown: PartDef | null,
  isFitted: boolean,
  offline: boolean,
  fitted: PartDef | null,
  /** How many offers there are, itself included, if it is one of a choice. */
  offers: number,
): BayAction {
  if (!shown) {
    return {
      label: 'EQUIP',
      enabled: false,
      note: 'Nothing on the floor fits here.',
      refused: false,
      refusal: '',
    };
  }
  if (isFitted) {
    const note = offline ? 'Offline until repaired.' : '';
    return { label: 'EQUIPPED', enabled: false, note, refused: false, refusal: '' };
  }
  const refusal = fitRefusal(world.player.build, selected, shown.id, content);
  if (refusal === 'power') {
    const refusal = needsPower(world, selected, shown.id);
    return { label: 'EQUIP', enabled: false, note: '', refused: true, refusal };
  }
  if (refusal !== null) {
    // The bay lists a part for this slot that no slot takes, so that it can be stripped.
    const refusal = 'Your core has no slot for it.';
    return { label: 'EQUIP', enabled: false, note: '', refused: true, refusal };
  }
  const notes = [
    ...(fitted ? [`Replaces ${bayName(fitted, world)}`] : []),
    ...(offline ? ['Fits offline'] : []),
    ...(offers > 1 ? [offers > 2 ? 'The other offers go' : 'The other offer goes'] : []),
  ];
  const note = notes.join('  ·  ');
  return { label: 'EQUIP', enabled: true, note, refused: false, refusal: '' };
}
