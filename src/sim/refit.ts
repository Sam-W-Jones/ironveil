import { fitRefusal, putPart, type SlotName } from './build';
import type { PlayerInput } from './player';
import { dropPart, salvageById, salvageInReach, takeSalvage } from './salvage';
import type { World } from './world';

/**
 * The refit (plan, Phase 2): standing on a part and pressing E opens the
 * refit screen on it, and the game waits while the screen is open. Choosing
 * a slot that can take the part fits it, and the part it replaces drops
 * where you stand. Leaving fits nothing and leaves the part on the floor.
 * The choices are inputs to the simulation, like keys, so a run with refits
 * replays the same from its seed and inputs.
 */
export interface Refit {
  /** The part on the floor the screen is open on. */
  readonly salvageId: number;
}

/**
 * Opens the refit screen on the part nearest the mech within the salvage's
 * reach, if there is one. Returns whether it opened.
 */
export function openRefit(world: World): boolean {
  const item = salvageInReach(world.floor, world.player, world.tuning.salvage.reach);
  if (!item) return false;
  world.refit = { salvageId: item.id };
  return true;
}

/**
 * Runs the open refit screen for one step, in place of everything else:
 * leaving closes it, and a slot that takes the part fits it and closes it.
 * A slot that cannot take the part changes nothing, and the screen stays
 * open.
 */
export function stepRefit(world: World, refit: Refit, input: PlayerInput): void {
  if (input.leave || !salvageById(world.floor, refit.salvageId)) {
    world.refit = null;
    return;
  }
  if (input.fitSlot !== null && fitSalvage(world, refit.salvageId, input.fitSlot)) {
    world.refit = null;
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
