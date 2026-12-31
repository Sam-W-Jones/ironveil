import type { Tuning } from '../config/tuning';
import type { PartDef, UpgradeDef } from '../data/schemas';
import { fitRefusal, putPart, SLOT_NAMES, type FitRefusal, type SlotName } from './build';
import { plainId, upgradedId } from './madeParts';
import { assayOf, spendAssay } from './heaps';
import type { Refit } from './refit';
import { clearOffers, salvageById, takeSalvage, type Salvage } from './salvage';
import { statsOf, type World } from './world';

/**
 * What the bay does to a part besides fitting it (plan, Phase 12): it strips
 * one from the floor for scrap, or spends scrap on one of a part's upgrades.
 * Only a run has scrap, so in the sandbox it does neither. Either needs its key
 * twice: the first press asks, and the second does it.
 */

/** What a second press would do: strip the part shown, or make the upgrade at this place in its list. */
export type Asked = 'strip' | number;

/** The part the bay shows: the one picked from the floor, or the one fitted in the slot. */
export interface Shown {
  readonly part: PartDef;
  /** Where it lies, or null for the one fitted. */
  readonly item: Salvage | null;
}

export function shownIn(
  { player, floor, content }: World,
  { selected, salvageId }: Pick<Refit, 'selected' | 'salvageId'>,
): Shown | null {
  const item = salvageId === null ? null : (salvageById(floor, salvageId) ?? null);
  const id = salvageId === null ? player.build[selected] : item?.partId;
  const part = content.parts.get(id ?? '');
  return part ? { part, item } : null;
}

/** The scrap a part comes to: by its tier, and for an upgraded one a share of what the upgrade cost. */
export function scrapIn({ tier, upgrade }: PartDef, { scrap }: Pick<Tuning, 'scrap'>): number {
  const back = upgrade === undefined ? 0 : Math.floor(scrap.upgradeCost * scrap.backShare);
  return scrap[tier] + back;
}

/** The upgrades a part has a choice of. One that is upgraded has made its choice, and has none. */
export const upgradesFor = (
  { content }: Pick<World, 'content'>,
  part: PartDef,
): readonly UpgradeDef[] =>
  part.upgrade === undefined ? (content.upgradesOf.get(plainId(part)) ?? []) : [];

/**
 * Why the part shown cannot be stripped, or null if it can:
 * - `run`: only a run has scrap;
 * - `fitted`: it is on the mech, and has to come off first.
 */
export type StripRefusal = 'run' | 'fitted';

export function stripRefusal({ run }: World, { item }: Shown): StripRefusal | null {
  if (!run) return 'run';
  return item ? null : 'fitted';
}

/**
 * Why an upgrade cannot be made, or null if it can:
 * - `run`: only a run has scrap;
 * - `none`: the part has no such upgrade, or has one already;
 * - `scrap`: you have too little;
 * - or as fitRefusal says, of a part on the mech which would then not fit.
 */
export type UpgradeRefusal = 'run' | 'none' | 'scrap' | FitRefusal;

export function upgradeRefusal(
  world: World,
  { part, item }: Shown,
  slot: SlotName,
  at: number,
): UpgradeRefusal | null {
  const { run, content, player, tuning } = world;
  if (!run) return 'run';
  const def = upgradesFor(world, part)[at];
  const id = def && upgradedId(part.id, def.id);
  // One that an edit in the debug panel has broken is not there to be made.
  if (id === undefined || !content.parts.has(id)) return 'none';
  if (run.scrap < tuning.scrap.upgradeCost) return 'scrap';
  return item ? null : fitRefusal(player.build, slot, id, content);
}

/** Asks for one of the two, or does it if it is what was asked for last. What cannot be done is not asked. */
export function askWorks(world: World, refit: Refit, asked: Asked): void {
  const shown = shownIn(world, refit);
  if (!shown) return;
  const refusal =
    asked === 'strip'
      ? stripRefusal(world, shown)
      : upgradeRefusal(world, shown, refit.selected, asked);
  if (refusal !== null || refit.asked !== asked) {
    refit.asked = refusal === null ? asked : null;
    return;
  }
  refit.asked = null;
  if (asked === 'strip') strip(world, refit, shown);
  else upgrade(world, refit, shown, asked);
}

/** Adds to the run's scrap, or takes from it. */
export function gainScrap({ run }: World, amount: number): void {
  if (run) run.scrap = Math.max(0, run.scrap + amount);
}

/** Takes the part shown apart. As with fitting one, taking one of a bay's offers takes the others away. */
function strip(world: World, refit: Refit, { part, item }: Shown): void {
  if (!item) return;
  takeSalvage(world.floor, item.id);
  if (item.offer) clearOffers(world.floor);
  const times = assayOf(world, statsOf(world));
  if (times !== 1) spendAssay(world);
  gainScrap(world, scrapIn(part, world.tuning) * times);
  world.tally.partsStripped += 1;
  refit.salvageId = null;
}

/** Makes the part shown into its upgraded one, where it is: on the mech, or on the floor. */
function upgrade(world: World, { selected }: Refit, { part, item }: Shown, at: number): void {
  const def = upgradesFor(world, part)[at];
  if (!def || !world.run) return;
  const id = upgradedId(part.id, def.id);
  if (item) item.partId = id;
  else putPart(world.player.build, selected, id);
  gainScrap(world, -world.tuning.scrap.upgradeCost);
  world.tally.partsUpgraded += 1;
  world.run.stats.upgrades += 1;
}

/** The first slot whose part has an upgrade still to make, or null. The bay opens on it when no part lies about. */
export const slotToUpgrade = (world: World): SlotName | null =>
  SLOT_NAMES.find((slot) => {
    const part = world.content.parts.get(world.player.build[slot] ?? '');
    return part !== undefined && upgradesFor(world, part).length > 0;
  }) ?? null;

/** Whether you could make an upgrade now to something you wear. */
export const canUpgrade = (world: World): boolean =>
  (world.run?.scrap ?? 0) >= world.tuning.scrap.upgradeCost && slotToUpgrade(world) !== null;
