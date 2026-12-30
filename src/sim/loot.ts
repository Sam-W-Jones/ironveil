import type { Content } from '../data/content';
import type {
  LootDef,
  LootOdds,
  LootSource,
  LootTiers,
  PartDef,
  Point,
  Rect,
  Tier,
} from '../data/schemas';
import { SLOT_NAMES, type MechStats } from './build';
import { circleTouchesRect, keepCircleInRect, pushCircleOutOfRect } from './collision';
import { zoneRect } from './doors';
import { isElite, type Enemy } from './enemy';
import type { Side } from './map';
import type { Rng } from './rng';
import { currentRoom, type Run } from './runState';
import { dropPart } from './salvage';
import { pickWeighted } from './weighted';
import type { World } from './world';

/**
 * What a run pays in parts (plan, Phase 4). loot.json says, for each sector
 * and each source, how often it pays and how likely each tier is. The tier is
 * picked first, then a part of it. Everything here draws from a generator of
 * the run's own, so nothing else in a fight changes what it gives.
 */

/** What a prospector does for loot. */
export interface LootLuck {
  /** Every chance of a part is this many times as good. */
  readonly dropScale: number;
  /** Each tier's odds are this many times those of the tier below, against what the table says. */
  readonly tierScale: number;
}

/** The tiers from the lowest up: the order the luck counts them in. */
const TIERS: readonly Tier[] = ['civil', 'military', 'prototype', 'veil'];

export interface PickRules {
  readonly luck: LootLuck | null;
  /** The parts that come up less often, `repeatShare` as much as the others. */
  readonly around: ReadonlySet<string>;
  readonly repeatShare: number;
  /** Which parts may come up at all. Every one when left out. */
  readonly suits?: (part: PartDef) => boolean;
  /** Take a part of this tier, if any suits, whatever the odds. */
  readonly tier?: Tier;
}

/**
 * Picks a part by a source's odds: its tier, then one of that tier. Tiers
 * where nothing suits are passed over. Null when no part suits at all. It
 * draws from `rng` twice, whatever comes of it.
 */
export function pickPart(
  content: Content,
  { tiers }: LootTiers,
  rng: Rng,
  { luck, around, repeatShare, suits = () => true, tier: wanted }: PickRules,
): string | null {
  const parts = [...content.parts.values()].filter(suits);
  const has = (tier: Tier) => parts.some((part) => part.tier === tier);
  const forced = wanted !== undefined && has(wanted);
  const weights = TIERS.map((tier, rank) => {
    if (!has(tier)) return 0;
    if (forced) return tier === wanted ? 1 : 0;
    return tiers[tier] * (luck?.tierScale ?? 1) ** rank;
  });
  const tier = TIERS[pickWeighted(rng, weights)];
  const choice = parts.filter((part) => part.tier === tier);
  const at = pickWeighted(
    rng,
    choice.map(({ id }) => (around.has(id) ? repeatShare : 1)),
  );
  // With repeats turned off and nothing else in the tier, a repeat it is.
  return (choice[at] ?? choice[0])?.id ?? null;
}

/** Whether a source pays this time. It draws from `rng` once. */
export const pays = ({ chance }: LootOdds, luck: LootLuck | null, rng: Rng): boolean =>
  rng.next() < chance * (luck?.dropScale ?? 1);

/** The current sector's loot. parseContent makes sure each has some. */
export function lootOf({ content }: World, { sector }: Run): LootDef {
  const { id } = content.sectors[sector];
  const loot = content.loot.get(id);
  if (!loot) throw new Error(`no loot for "${id}"`);
  return loot;
}

/** The parts that come up less often: those on the mech, and those lying in the room. */
export function partsAround({ player, floor }: World): Set<string> {
  const around = new Set(floor.items.map(({ partId }) => partId));
  for (const slot of SLOT_NAMES) {
    const id = player.build[slot];
    if (id !== null) around.add(id);
  }
  return around;
}

/** Picks one part from a source's odds, for where the mech is now and what it has fitted. By `run.loot` unless given another. */
export function pickFrom(
  world: World,
  run: Run,
  source: LootSource,
  luck: LootLuck | null,
  { rng = run.loot, ...rules }: Pick<PickRules, 'suits' | 'tier'> & { readonly rng?: Rng } = {},
): string | null {
  const { content, tuning } = world;
  return pickPart(content, lootOf(world, run)[source], rng, {
    luck,
    around: partsAround(world),
    repeatShare: tuning.loot.repeatShare,
    ...rules,
  });
}

/** What an enemy you killed is to the loot table. */
const sourceOf = (enemy: Enemy): 'enemy' | 'elite' => (isElite(enemy) ? 'elite' : 'enemy');

/** Rolls for a part where an enemy that is no boss died. */
export function lootKill(world: World, run: Run, enemy: Enemy, { luck }: MechStats): void {
  const source = sourceOf(enemy);
  // An elite room pays its two parts for certain: see prizes.ts.
  if (source === 'elite' && currentRoom(run).kind === 'elite') return;
  if (!pays(lootOf(world, run)[source], luck, run.loot)) return;
  leaveFrom(world, run, source, luck, enemy);
}

/** Drops a part from a source's odds at `at`, or beside a part that lies there already. */
export function leaveFrom(
  world: World,
  run: Run,
  source: LootSource,
  luck: LootLuck | null,
  at: Point,
): void {
  const id = pickFrom(world, run, source, luck);
  if (id !== null) layDown(world, id, at);
}

/** Puts a part on the floor at `at`, or clear of one that lies there. */
export function layDown(world: World, id: string, at: Point): void {
  dropPart(world.floor, id, freeSpot(world, at), false, world.tuning.salvage);
}

/** How many ways round a spot are tried for a place, before the nearest to the mech is taken as it is. */
const DIRECTIONS = 16;

/** Whether a part may lie at p: on the floor, off cover and the room's doors, and clear of every other part's ring. */
function isFreeAt(world: World, p: Point): boolean {
  const { floor, arena, tuning, run } = world;
  const inside = (r: Rect) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
  if (!inside(arena.floor) || arena.cover.some((block) => circleTouchesRect(p.x, p.y, 1, block))) {
    return false;
  }
  const doors = run ? Object.keys(run.map.rooms[run.roomId].doors) : [];
  if (doors.some((side) => inside(zoneRect(arena, side as Side, tuning.run)))) return false;
  const ring = tuning.salvage.ringRadius;
  return !floor.items.some((item) => Math.hypot(item.x - p.x, item.y - p.y) < ring);
}

/**
 * `at`, or if it is not a place a part can lie (see isFreeAt), the nearest
 * that is: first a ring's width and a half nearer the mech, then round it by
 * a turn, then farther out. Cover and the walls push a try aside first.
 */
export function freeSpot(world: World, at: Point): Point {
  if (isFreeAt(world, at)) return { x: at.x, y: at.y };
  const { player, arena, tuning } = world;
  const ring = tuning.salvage.ringRadius;
  const way = Math.atan2(player.y - at.y, player.x - at.x);
  let first: Point | null = null;
  for (const reach of [2, 3, 4]) {
    for (let k = 0; k < DIRECTIONS; k++) {
      const angle = way + (k * 2 * Math.PI) / DIRECTIONS;
      const spot = {
        x: at.x + reach * ring * Math.cos(angle),
        y: at.y + reach * ring * Math.sin(angle),
      };
      for (const block of arena.cover) pushCircleOutOfRect(spot, ring, block);
      keepCircleInRect(spot, ring, arena.floor);
      first ??= spot;
      if (isFreeAt(world, spot)) return spot;
    }
  }
  return first ?? { x: at.x, y: at.y };
}
