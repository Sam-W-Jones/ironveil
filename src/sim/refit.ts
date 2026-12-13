import type { Tuning } from '../config/tuning';
import type { Content } from '../data/content';
import { fitRefusal, putPart, SLOT_KIND, SLOT_NAMES, type Build, type SlotName } from './build';
import type { PlayerInput } from './player';
import { dropPart, salvageById, salvageInReach, takeSalvage } from './salvage';
import { stepsIn } from './time';
import type { World } from './world';

/**
 * The refit (plan, Phase 2): standing on a part and pressing E opens the
 * refit screen on it, and the game waits while the screen is open.
 *
 * A slot key or a click on a slot picks that slot, and the screen previews
 * what fitting the part there would change. Picking the same slot again,
 * or Enter, fits it there, if it can go there, and the part it replaces
 * drops where you stand. Esc leaves, and the part stays on the floor.
 * Either way the screen then takes a moment to close, to show the part
 * going on and to zoom back out, and the game waits for that too.
 *
 * Every choice is an input to the simulation, like a key, so a run with
 * refits replays the same from its seed and inputs.
 */
export interface Refit {
  /** The part on the floor the screen opened on. */
  readonly salvageId: number;
  /** That part's id in parts.json, kept for the screen once the part is off the floor. */
  readonly partId: string;
  /** Steps since the screen opened: 1 in the first step it runs. */
  age: number;
  /** The slot picked, whose fit the screen previews, or null for none. */
  selected: SlotName | null;
  /** How the screen is closing, once a part is fitted or it is left; null while choosing. */
  ending: RefitEnding | null;
}

/** How the refit screen closes. */
export interface RefitEnding {
  /** The slot the part went into, or null when the screen was left without fitting. */
  readonly slot: SlotName | null;
  /** The part it replaced, or null where the slot was empty. */
  readonly replaced: string | null;
  /** Whether the part it replaced was offline. */
  readonly replacedOffline: boolean;
  /** Steps since the screen began to close: 0 in the step it does. */
  age: number;
}

/**
 * The step of the closing in which a fitted part finishes sliding on: the
 * tally counts the fit then, for its sound. At least 1, so a fit with no
 * slide still counts.
 */
export function seatedStep(settings: Tuning['refit']): number {
  return Math.max(1, Math.ceil(stepsIn(settings.slideMs)));
}

/**
 * How many steps the screen takes to close: a fit slides the part on, then
 * zooms out; leaving only zooms out.
 */
export function closingSteps(ending: RefitEnding, settings: Tuning['refit']): number {
  const slide = ending.slot === null ? 0 : stepsIn(settings.slideMs);
  return slide + stepsIn(settings.zoomMs);
}

/**
 * The slot the screen first picks for a part: the first it fits, else the
 * first of its kind, so you can see why it does not fit. Null if no slot
 * takes its kind.
 */
export function firstPick(build: Build, partId: string, content: Content): SlotName | null {
  const fits = SLOT_NAMES.find((slot) => fitRefusal(build, slot, partId, content) === null);
  if (fits) return fits;
  const kind = content.parts.get(partId)?.slot;
  return SLOT_NAMES.find((slot) => SLOT_KIND[slot] === kind) ?? null;
}

/**
 * Opens the refit screen on the part nearest the mech within the salvage's
 * reach, if there is one. Returns whether it opened.
 */
export function openRefit(world: World): boolean {
  const item = salvageInReach(world.floor, world.player, world.tuning.salvage.reach);
  if (!item) return false;
  world.refit = {
    salvageId: item.id,
    partId: item.partId,
    age: 0,
    selected: firstPick(world.player.build, item.partId, world.content),
    ending: null,
  };
  return true;
}

/**
 * Runs the refit screen for one step, in place of everything else. While
 * choosing: Esc begins to close it; a pick changes the slot, or fits the
 * part if it picks the slot already picked; Enter fits the part in the
 * picked slot. A slot that cannot take the part changes nothing. Once
 * closing, it closes after closingSteps.
 */
export function stepRefit(world: World, refit: Refit, input: PlayerInput): void {
  refit.age += 1;
  const { ending } = refit;
  if (ending) {
    ending.age += 1;
    const settings = world.tuning.refit;
    if (ending.slot !== null && ending.age === seatedStep(settings)) world.tally.partsFitted += 1;
    if (ending.age >= closingSteps(ending, settings)) world.refit = null;
    return;
  }
  if (!salvageById(world.floor, refit.salvageId)) {
    world.refit = null;
    return;
  }
  if (input.leave) {
    refit.ending = { slot: null, replaced: null, replacedOffline: false, age: 0 };
    return;
  }
  let confirm = input.confirm;
  if (input.pickSlot !== null) {
    if (input.pickSlot === refit.selected) confirm = true;
    else refit.selected = input.pickSlot;
  }
  if (!confirm || refit.selected === null) return;
  const slot = refit.selected;
  const { build, armour } = world.player;
  const replaced = build[slot];
  const replacedOffline = armour.offline[slot];
  if (fitSalvage(world, refit.salvageId, slot)) {
    refit.ending = { slot, replaced, replacedOffline, age: 0 };
  }
}

/**
 * Fits the part on the floor with this id into `slot`, unless fitRefusal
 * refuses: a slot of the wrong kind, or not enough power. The part comes
 * off the floor and works, unless it was offline when it was dropped. The
 * part it replaces, if any, drops where the mech stands, still offline if
 * it was. Returns whether it fitted.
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
  putPart(build, slot, item.partId);
  armour.offline[slot] = item.offline;
  if (replaced !== null) {
    dropPart(world.floor, replaced, player, wasOffline, world.tuning.salvage);
  }
  return true;
}
