import type { Tuning } from '../config/tuning';
import type { Content } from '../data/content';
import { isPlain } from './madeParts';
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
import { SLOT_NAMES, slotKinds, type MechStats } from './build';
import { circleTouchesRect, keepCircleInRect, pushCircleOutOfRect } from './collision';
import { zoneRect } from './doors';
import { isElite, type Enemy } from './enemy';
import type { Side } from './map';
import { STREAM, streamRng, type Rng } from './rng';
import { currentRoom, type Run } from './runState';
import { dropPart } from './salvage';
import { pickWeighted } from './weighted';
import type { World } from './world';

/**
 * What a run pays in parts (plan, Phase 4). loot.json says, for each sector
 * and each source, how often it pays and how likely each tier is. The tier is
 * picked first, then a plain part of it, and last, by a draw of its own, the
 * modifier it may have (see rollMod). Everything here draws from a generator of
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
  /**
   * The parts that come up less often, `repeatShare` as much as the others. A
   * plain part that is only there with a modifier comes up half way between.
   */
  readonly around: ReadonlySet<string>;
  readonly repeatShare: number;
  /** How often a strange part comes up against others of its tier. */
  readonly strangeShare?: number;
  /** Which parts may come up at all. Every one when left out. */
  readonly suits?: (part: PartDef) => boolean;
  /** How many times as likely a part is as others of its tier: 1 for each when left out. */
  readonly leans?: (part: PartDef) => number;
  /** Take a part of this tier, if any suits, whatever the odds. */
  readonly tier?: Tier;
}

/**
 * Picks a plain part by a source's odds: its tier, then one of that tier. Tiers
 * where nothing suits are passed over. Null when no part suits at all. It
 * draws from `rng` twice, whatever comes of it. A part with a modifier is
 * never picked here: see rollMod.
 */
export function pickPart(
  content: Content,
  { tiers }: LootTiers,
  rng: Rng,
  rules: PickRules,
): string | null {
  const { luck, around, repeatShare, strangeShare = 1, tier: wanted } = rules;
  const { suits = () => true, leans = () => 1 } = rules;
  const parts = [...content.parts.values()].filter((part) => isPlain(part) && suits(part));
  const withMod = new Set([...around].map((id) => content.parts.get(id)?.base));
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
    choice.map(
      (part) =>
        weightOf(part.id, around, withMod, repeatShare) *
        (part.strange ? strangeShare : 1) *
        leans(part),
    ),
  );
  // With repeats turned off and nothing else in the tier, a repeat it is.
  return (choice[at] ?? choice[0])?.id ?? null;
}

/** How likely a plain part is against others: a repeat less, and one you have only with a modifier half as much less. */
function weightOf(
  id: string,
  around: ReadonlySet<string>,
  withMod: ReadonlySet<string | undefined>,
  repeatShare: number,
): number {
  if (around.has(id)) return repeatShare;
  return withMod.has(id) ? (1 + repeatShare) / 2 : 1;
}

/** The chance that a part of this tier has a modifier. Civil and Veil-touched parts never do. */
export function modChance({ loot }: Pick<Tuning, 'loot'>, tier: Tier): number {
  if (tier === 'military') return loot.modMilitary;
  return tier === 'prototype' ? loot.modPrototype : 0;
}

/**
 * Whether a plain part has a modifier, and which, by a draw of its own: from a
 * generator made from the run's seed and `key` alone, so that no other draw
 * in the run moves for it. `key` tells one pick from the next: the state of
 * the generator that picked the part will do, since each pick moves it.
 */
export function rollMod(
  { content, tuning }: Pick<World, 'content' | 'tuning'>,
  seed: number,
  key: number,
  id: string,
): string {
  const part = content.parts.get(id);
  const made = content.variants.get(id);
  if (!part || !made || made.length === 0) return id;
  const rng = streamRng(seed, STREAM.mods, key);
  if (rng.next() >= modChance(tuning, part.tier)) return id;
  return made[rng.int(0, made.length - 1)].id;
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

/** How many times a pick that came to a part to be avoided is tried again. */
const TRIES = 6;

/**
 * Picks one part from a source's odds, for where the mech is now and what it
 * has fitted: a plain part, and its modifier if it has one. By `run.loot`
 * unless given another. A part in `avoid`, by its id as it comes, is picked
 * again, and is never the result. Nor is one of a kind that no slot of your
 * mech takes, as some cores leave no place for a head, unless `anyKind` lets it.
 */
export function pickFrom(
  world: World,
  run: Run,
  source: LootSource,
  luck: LootLuck | null,
  {
    rng = run.loot,
    avoid,
    anyKind = false,
    suits = () => true,
    ...rules
  }: Pick<PickRules, 'suits' | 'tier' | 'leans'> & {
    readonly rng?: Rng;
    readonly avoid?: ReadonlySet<string>;
    readonly anyKind?: boolean;
  } = {},
): string | null {
  const { content, tuning, player } = world;
  const kinds = new Set(Object.values(slotKinds(player.build, content.parts)));
  for (let attempt = 0; attempt < TRIES; attempt++) {
    const plain = pickPart(content, lootOf(world, run)[source], rng, {
      luck,
      around: partsAround(world),
      repeatShare: tuning.loot.repeatShare,
      strangeShare: tuning.loot.strangeShare,
      suits: (part) => (anyKind || kinds.has(part.slot)) && suits(part),
      ...rules,
    });
    if (plain === null) return null;
    const id = rollMod(world, run.seed, rng.state, plain);
    if (!avoid?.has(id)) return id;
  }
  return null;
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

/** Puts a part on the floor at `at`, or clear of one that lies there, and `off` cover and walls by this much. */
export function layDown(world: World, id: string, at: Point, off?: number): void {
  dropPart(world.floor, id, freeSpot(world, at, off), false, world.tuning.salvage);
}

/** How many ways round a spot are tried for a place, before the nearest to the mech is taken as it is. */
const DIRECTIONS = 16;

/** Whether a part may lie at p: on the floor, `off` cover and walls by this much, off the room's doors, and clear of every other part's ring. */
function isFreeAt(world: World, p: Point, off: number): boolean {
  const { floor, arena, tuning, run } = world;
  const inside = (r: Rect) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
  const { x, y, w, h } = arena.floor;
  const wall = Math.min(p.x - x, p.y - y, x + w - p.x, y + h - p.y);
  if (wall < off || arena.cover.some((b) => circleTouchesRect(p.x, p.y, Math.max(1, off), b))) {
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
export function freeSpot(world: World, at: Point, off = 0): Point {
  if (isFreeAt(world, at, off)) return { x: at.x, y: at.y };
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
      if (isFreeAt(world, spot, off)) return spot;
    }
  }
  return first ?? { x: at.x, y: at.y };
}
