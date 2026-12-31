import type { Tuning } from '../config/tuning';
import type { Content } from '../data/content';
import {
  fitRefusal,
  isRequired,
  mechStats,
  misfits,
  putPart,
  SLOT_NAMES,
  slotKinds,
  slotsFor,
  type Build,
  type SlotName,
} from './build';
import { noteCouplings } from './couplings';
import { isLocked } from './doors';
import type { PlayerInput } from './player';
import {
  clearOffers,
  dropPart,
  salvageById,
  salvageInReach,
  takeSalvage,
  type Salvage,
} from './salvage';
import { USUAL_KINDS, type PartKind } from './slots';
import { countOne } from './tally';
import { stepsIn } from './time';
import { freshGun } from './weapon';
import { askWorks, slotToUpgrade, type Asked } from './works';
import type { World } from './world';

/**
 * The refit (plan, Phase 2, reworked in Phase 2b for the bay): E opens the
 * refit bay, and the game waits while it is open. In a run that needs the
 * room's fight to be over, and any part in the room will do, or none (Phase
 * 12). In the sandbox it needs a part in reach, at any time.
 *
 * One slot is always picked. The bay shows one part for it: the part fitted
 * there, or one of the parts of its kind lying in the room, which you browse
 * one by one. Enter equips the part shown, if it can go there, and the part
 * it replaces goes on the floor where you stand, so it can be browsed too.
 * The bay stays open for the next change until Esc or E. It can also strip the
 * part shown, or upgrade it: see works.ts.
 *
 * Every choice is an input to the simulation, like a key, so a run with
 * refits replays the same from its seed and inputs.
 */
export interface Refit {
  /** The slot picked. */
  selected: SlotName;
  /** The part on the floor being shown for that slot, or null for the one fitted there. */
  salvageId: number | null;
  /** Steps since the bay opened: 1 in the first step it runs. */
  age: number;
  /** Steps since it began to close: 0 in the step it does. Null while it is open. */
  closing: number | null;
  /** What was asked for and waits for a second press to be sure, or null. */
  asked: Asked | null;
}

/** How many steps the bay takes to close: the game waits for the view to come back. */
export const closingSteps = (settings: Tuning['refit']): number =>
  Math.max(1, Math.ceil(stepsIn(settings.zoomMs)));

/**
 * The slot the bay first picks for a part: the first it fits, else the first
 * of its kind, so you can see why it does not fit.
 */
export function firstPick(build: Build, partId: string, content: Content): SlotName {
  const fits = SLOT_NAMES.find((slot) => fitRefusal(build, slot, partId, content) === null);
  if (fits) return fits;
  const kind = content.parts.get(partId)?.slot;
  return kind ? slotsFor(kind, build, content.parts)[0] : 'core';
}

/**
 * The parts lying in the room that are the kind a slot takes, oldest first.
 * After them come those of the kind it usually takes, if your core gives that
 * kind no slot at all: they cannot be fitted, but they can be stripped.
 */
export function partsFor({ player, content, floor }: World, slot: SlotName): Salvage[] {
  const kinds = slotKinds(player.build, content.parts);
  const ofKind = (kind: PartKind): Salvage[] =>
    floor.items.filter((item) => content.parts.get(item.partId)?.slot === kind);
  const usual = USUAL_KINDS[slot];
  const homeless = SLOT_NAMES.every((each) => kinds[each] !== usual);
  return homeless ? [...ofKind(kinds[slot]), ...ofKind(usual)] : ofKind(kinds[slot]);
}

/**
 * Whether the room is quiet enough for the bay in a run: its doors are open and
 * nothing is alive (plan, Phase 3, decision 7), so that it is no pause from a fight.
 */
const isQuiet = ({ run, enemies }: World): boolean =>
  run !== null && !isLocked(run) && enemies.length === 0;

/**
 * The part E would open the bay on now, or null for none: the nearest to the
 * mech, which in a run may lie anywhere in the room.
 */
export function partToOpenOn(world: World): Salvage | null {
  const { run, floor, player, tuning } = world;
  if (!run) return salvageInReach(floor, player, tuning.salvage.reach);
  return isQuiet(world) ? salvageInReach(floor, player, Infinity) : null;
}

/** Whether E would open the bay now. */
export const mayRefit = (world: World): boolean => isQuiet(world) || partToOpenOn(world) !== null;

/**
 * Opens the bay on the part nearest you, or with none about, on the first you
 * wear that could still be upgraded. Returns whether it opened: see mayRefit.
 */
export function openRefit(world: World): boolean {
  if (!mayRefit(world)) return false;
  const item = partToOpenOn(world);
  world.refit = {
    selected: item
      ? firstPick(world.player.build, item.partId, world.content)
      : (slotToUpgrade(world) ?? 'core'),
    salvageId: item?.id ?? null,
    ...{ age: 0, closing: null, asked: null },
  };
  return true;
}

/**
 * Runs the bay for one step, in place of everything else. Esc or E begins to
 * close it. A pick, or a step up or down the slots, changes the slot, and
 * picking the slot already picked shows its next part. Browsing shows the
 * next or last part. Enter equips the part shown, and removing puts the
 * fitted part on the floor. Stripping and upgrading are in works.ts. Whatever
 * cannot be done changes nothing.
 */
export function stepRefit(world: World, refit: Refit, input: PlayerInput): void {
  refit.age += 1;
  if (refit.closing !== null) {
    refit.closing += 1;
    // A bay left while still opening has less far to go back.
    const opened = refit.age - refit.closing;
    if (refit.closing >= Math.min(closingSteps(world.tuning.refit), opened)) world.refit = null;
    return;
  }
  if (input.leave || input.interact) {
    refit.closing = 0;
    return;
  }
  // The part shown may have gone, such as one the panel's changes removed.
  if (refit.salvageId !== null && !salvageById(world.floor, refit.salvageId)) {
    refit.salvageId = null;
  }
  // Doing anything else takes back what was asked for.
  if (input.strip) askWorks(world, refit, 'strip');
  else if (input.upgrade !== null) askWorks(world, refit, input.upgrade);
  else if (doesSomething(input)) refit.asked = null;
  if (input.slotStep !== 0) {
    const at = SLOT_NAMES.indexOf(refit.selected) + Math.sign(input.slotStep);
    pickSlot(world, refit, SLOT_NAMES[(at + SLOT_NAMES.length) % SLOT_NAMES.length] as SlotName);
  }
  if (input.pickSlot !== null) {
    if (input.pickSlot === refit.selected) browse(world, refit, 1);
    else pickSlot(world, refit, input.pickSlot);
  }
  if (input.browse !== 0) browse(world, refit, input.browse);
  // Beside a part from the floor, taking one off would seem to mean that one.
  if (input.remove && refit.salvageId === null) {
    const dropped = removePart(world, refit.selected);
    if (dropped) refit.salvageId = dropped.id;
  } else if (input.confirm && refit.salvageId !== null) {
    if (fitSalvage(world, refit.salvageId, refit.selected)) {
      refit.salvageId = null;
      world.tally.partsFitted += 1;
      countOne(world.tally.fitsOf, world.player.build[refit.selected] ?? '');
      if (world.run) world.run.stats.partsFitted += 1;
      const { build, armour } = world.player;
      const { couplings } = mechStats(build, world.content, world.tuning, armour.offline);
      noteCouplings(world.tally, couplings);
    }
  }
}

const doesSomething = ({ slotStep, pickSlot, browse, remove, confirm }: PlayerInput): boolean =>
  slotStep !== 0 || pickSlot !== null || browse !== 0 || remove || confirm;

/** Picks a slot, showing the part fitted there, or the first part for it when it is empty. */
function pickSlot(world: World, refit: Refit, slot: SlotName): void {
  refit.selected = slot;
  refit.salvageId =
    world.player.build[slot] === null ? (partsFor(world, slot)[0]?.id ?? null) : null;
}

/**
 * Shows the next part for the picked slot, or the last one for a negative
 * `by`. The fitted part comes first, then those on the floor, and the list
 * goes round. An empty slot has no fitted part to show.
 */
function browse(world: World, refit: Refit, by: number): void {
  const list: (number | null)[] = partsFor(world, refit.selected).map((item) => item.id);
  if (world.player.build[refit.selected] !== null || list.length === 0) list.unshift(null);
  const at = Math.max(0, list.indexOf(refit.salvageId)) + Math.sign(by);
  refit.salvageId = list[(at + list.length) % list.length] ?? null;
}

/**
 * Fits the part on the floor with this id into `slot`, unless fitRefusal
 * refuses: a slot of the wrong kind, or not enough power. The part comes
 * off the floor and works, unless it was offline when it was dropped. The
 * part it replaces, if any, drops where the mech stands, still offline if
 * it was, and so does whatever another core does not take. Fitting one of a
 * salvage bay's offers takes the others away. Returns whether it fitted.
 */
export function fitSalvage(world: World, id: number, slot: SlotName): boolean {
  const item = salvageById(world.floor, id);
  if (!item) return false;
  const { player, content } = world;
  const { build, armour } = player;
  if (fitRefusal(build, slot, item.partId, content) !== null) return false;
  const replaced = build[slot];
  const wasOffline = armour.offline[slot];
  takeSalvage(world.floor, id);
  if (item.offer) clearOffers(world.floor);
  putPart(build, slot, item.partId);
  armour.offline[slot] = item.offline;
  freshGun(player.weapon, slot);
  if (replaced !== null) {
    dropPart(world.floor, replaced, player, wasOffline, world.tuning.salvage);
  }
  for (const other of misfits(build, content)) removePart(world, other);
  return true;
}

/**
 * Takes the part out of `slot` and puts it on the floor where the mech
 * stands, still offline if it was. The core and legs must stay. Returns the
 * part on the floor, or null if there was nothing to take.
 */
export function removePart(world: World, slot: SlotName): Salvage | null {
  const { build, armour } = world.player;
  const id = build[slot];
  if (id === null || isRequired(slot)) return null;
  const wasOffline = armour.offline[slot];
  putPart(build, slot, null);
  armour.offline[slot] = false;
  return dropPart(world.floor, id, world.player, wasOffline, world.tuning.salvage);
}
