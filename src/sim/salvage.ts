import type { Tuning } from '../config/tuning';
import type { Content } from '../data/content';
import type { Point } from '../data/schemas';
import { isVeilTouched } from './build';
import type { Heap } from './heaps';
import type { LootLuck } from './loot';
import type { Rng } from './rng';

/**
 * Salvage (plan, Phase 2, decision 5): parts lying on the floor. An enemy
 * you kill sometimes drops one, and a part you replace in a refit drops where
 * you stand, so you can change your mind. The sandbox picks evenly from every
 * part, and a run goes by its loot table: see loot.ts.
 * Salvage lies where it fell until the room resets, or in a run until the
 * sector ends. Pressing E opens the refit bay on it: see refit.ts.
 */

/** One part on the floor. */
export interface Salvage {
  /** Unique within the world, so a refit can name the part it is open on. */
  readonly id: number;
  /** The part's id. Only an upgrade made where it lies changes it: see works.ts. */
  partId: string;
  readonly x: number;
  readonly y: number;
  /** A part replaced while it was offline is still offline. */
  readonly offline: boolean;
  /** One of a salvage bay's three offers: fitting it takes the others away. Left out for every other part. */
  readonly offer?: true;
}

/** Everything on the floor. */
export interface Floor {
  /** Oldest first. */
  readonly items: Salvage[];
  nextId: number;
  /** Parts the debug panel asked to drop at your feet, dropped in the next step. */
  requests: number;
  /** Scrap that lies about, to be walked over: see heaps.ts. */
  readonly heaps: Heap[];
  /** The room that has paid double for a part already, as heaps.ts names it, or null. */
  assayed: string | null;
}

export function createFloor(): Floor {
  return { items: [], nextId: 0, requests: 0, heaps: [], assayed: null };
}

/** Takes every part off the floor, as when the room resets. Ids carry on. */
export function clearFloor(floor: Floor): void {
  floor.items.length = 0;
  floor.heaps.length = 0;
}

/**
 * Puts a part on the floor at `at`. With `maxOnFloor` already there, the
 * oldest goes first, so a long fight never piles up parts without end. An
 * offer does not count, and never goes to make room.
 */
export function dropPart(
  floor: Floor,
  partId: string,
  at: Point,
  offline: boolean,
  settings: Tuning['salvage'],
): Salvage {
  const item: Salvage = { id: floor.nextId, partId, x: at.x, y: at.y, offline };
  floor.nextId += 1;
  const { items } = floor;
  let loose = 0;
  for (const { offer } of items) if (!offer) loose += 1;
  for (; loose >= Math.max(1, settings.maxOnFloor); loose--) {
    items.splice(
      items.findIndex(({ offer }) => !offer),
      1,
    );
  }
  items.push(item);
  return item;
}

/** Puts one of a salvage bay's offers on its stand. */
export function placeOffer(floor: Floor, partId: string, at: Point): void {
  floor.items.push({ id: floor.nextId, partId, x: at.x, y: at.y, offline: false, offer: true });
  floor.nextId += 1;
}

/** Takes every offer off the floor, once one of them has been fitted. */
export function clearOffers(floor: Floor): void {
  for (let i = floor.items.length - 1; i >= 0; i--) {
    if (floor.items[i].offer) floor.items.splice(i, 1);
  }
}

/**
 * A part picked evenly by `rng` from every one in parts.json but the
 * Veil-touched: those come only from a run's loot, by its odds.
 */
export function randomPartId(content: Content, rng: Rng): string {
  const ids: string[] = [];
  for (const [id, part] of content.parts) if (!isVeilTouched(part)) ids.push(id);
  return ids[rng.int(0, ids.length - 1)] as string;
}

/**
 * Rolls for a drop where an enemy died in the sandbox: a `dropChance` share of kills drop
 * a random part. It draws from `rng` once for every kill, whatever the
 * chance, and once more for the part when one drops. A prospector's `luck`
 * makes the chance better, but there are no odds of a tier here to better.
 */
export function rollDrop(
  floor: Floor,
  at: Point,
  content: Content,
  settings: Tuning['salvage'],
  rng: Rng,
  luck: LootLuck | null = null,
): void {
  if (rng.next() >= settings.dropChance * (luck?.dropScale ?? 1)) return;
  dropPart(floor, randomPartId(content, rng), at, false, settings);
}

/** The part nearest `at` within `reach` of it, or null if there is none. */
export function salvageInReach(floor: Floor, at: Point, reach: number): Salvage | null {
  let nearest: Salvage | null = null;
  let best = reach;
  for (const item of floor.items) {
    const distance = Math.hypot(item.x - at.x, item.y - at.y);
    if (distance <= best) {
      nearest = item;
      best = distance;
    }
  }
  return nearest;
}

/** The part on the floor with this id, or undefined if it has gone. */
export function salvageById(floor: Floor, id: number): Salvage | undefined {
  return floor.items.find((item) => item.id === id);
}

/** Takes the part with this id off the floor. */
export function takeSalvage(floor: Floor, id: number): void {
  const i = floor.items.findIndex((item) => item.id === id);
  if (i >= 0) floor.items.splice(i, 1);
}
