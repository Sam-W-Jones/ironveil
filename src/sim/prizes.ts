import type { Tuning } from '../config/tuning';
import type { PartDef, Point, PrizeId } from '../data/schemas';
import { mendPips, offlineSlots } from './armour';
import { slotKinds, type MechStats } from './build';
import { freeSpot, layDown, partsAround, pickFrom, type LootLuck } from './loot';
import type { MapRoom, RoomId, SectorMap } from './map';
import type { Rng } from './rng';
import { STREAM, streamRng } from './rng';
import { layOffers } from './salvageBay';
import { currentRoom, currentSector, type Run } from './runState';
import { pickWeighted } from './weighted';
import { gainScrap } from './works';
import type { World } from './world';

/**
 * Prizes (plan, Phase 8): every plain fight has one, rolled when the sector's
 * map is made, and always pays it when the fight is won. An elite room pays
 * a choice of two parts instead. How often each prize comes up is the
 * `prizes` group in runTuning.ts.
 */

/** The kinds of part each prize that pays one lays down. */
const KINDS: Readonly<Record<'arms' | 'frame' | 'systems', readonly PartDef['slot'][]>> = {
  arms: ['arm'],
  frame: ['core', 'legs'],
  systems: ['head', 'back'],
};

/** Every prize, in the order of the tuning. A test checks it against PRIZES, which sim code may not import. */
export const PRIZES: readonly PrizeId[] = ['arms', 'frame', 'systems', 'repair', 'cache', 'scrap'];

const ALL_KINDS: readonly PartDef['slot'][] = ['arm', 'core', 'legs', 'head', 'back'];

/** Rooms with another room in common next door: the doors out of one room lead to these. */
function siblings(map: SectorMap, room: MapRoom): MapRoom[] {
  const found = new Set<RoomId>();
  for (const via of Object.values(room.doors)) {
    for (const next of Object.values(map.rooms[via].doors)) found.add(next);
  }
  found.delete(room.id);
  return [...found].map((id) => map.rooms[id]).filter((other) => other.kind === 'fight');
}

/**
 * Gives every plain fight in the map a prize, from its own generator so that
 * the map's shape never depends on it. Where it can be helped, no two rooms
 * that one room's doors lead to hold the same. In the first sector one of the
 * fights next to the start pays arms, unless arms are turned off.
 */
export function dealPrizes(
  map: SectorMap,
  rng: Rng,
  weights: Tuning['prizes'],
  first: boolean,
): SectorMap {
  const given = new Map<RoomId, PrizeId>();
  if (first && weights.arms > 0) {
    const next = Object.values(map.rooms[0].doors).filter((id) => map.rooms[id].kind === 'fight');
    if (next.length > 0) given.set(next[rng.int(0, next.length - 1)], 'arms');
  }
  for (const room of map.rooms) {
    if (room.kind !== 'fight' || given.has(room.id)) continue;
    const taken = new Set(siblings(map, room).map(({ id }) => given.get(id)));
    const open = PRIZES.map((id) => (taken.has(id) ? 0 : weights[id]));
    const all = PRIZES.map((id) => weights[id]);
    // With every prize taken nearby, or left at no weight, repeat one.
    const pick = pickWeighted(rng, open.some((w) => w > 0) ? open : all);
    given.set(room.id, PRIZES[Math.max(0, pick)]);
  }
  return {
    ...map,
    rooms: map.rooms.map((room) => ({ ...room, prize: given.get(room.id) ?? null })),
  };
}

/** The generator a sector's prizes are dealt from. */
export const prizeRng = (seed: number, sector: number): Rng =>
  streamRng(seed, STREAM.prizes, sector);

/**
 * One part of a kind from a cleared room's tiers: one you do not wear and
 * that does not lie in the room if there is one, else any of that kind.
 */
function pickOfKind(world: World, run: Run, luck: LootLuck | null, fits: (p: PartDef) => boolean) {
  const around = partsAround(world);
  const anyKind = true;
  const suits = (part: PartDef) => fits(part) && !around.has(part.id);
  return (
    // A copy of a part you wear with its own modifier is not a new part either.
    pickFrom(world, run, 'clear', luck, { suits, anyKind, avoid: around }) ??
    pickFrom(world, run, 'clear', luck, { suits: fits, anyKind })
  );
}

/**
 * Lays down a part for one of `kinds`, drawn from the sector's loot: one your
 * mech has a slot for, unless it has none for any of them. What a sign
 * promised is paid all the same, and is worth its scrap. Returns its kind, or
 * null if none was.
 */
function layPart(
  world: World,
  run: Run,
  luck: LootLuck | null,
  kinds: readonly PartDef['slot'][],
  at: Point,
): PartDef['slot'] | null {
  const taken = Object.values(slotKinds(world.player.build, world.content.parts));
  const wanted = kinds.filter((kind) => taken.includes(kind));
  const from = wanted.length > 0 ? wanted : kinds;
  const kind = from[run.loot.int(0, from.length - 1)];
  const id = pickOfKind(world, run, luck, (part) => part.slot === kind);
  if (id === null) return null;
  layDown(world, id, at);
  return kind;
}

/** Pays what a won fight's prize promises, where its last enemy fell. */
export function payPrize(world: World, run: Run, { luck, armour }: MechStats, at: Point): void {
  const { prize } = currentRoom(run);
  const { player, tuning } = world;
  switch (prize) {
    case 'arms':
    case 'frame':
    case 'systems':
      layPart(world, run, luck, KINDS[prize], at);
      return;
    case 'cache': {
      // Two parts for different kinds of slot.
      const first = layPart(world, run, luck, ALL_KINDS, at);
      layPart(
        world,
        run,
        luck,
        ALL_KINDS.filter((kind) => kind !== first),
        at,
      );
      return;
    }
    case 'repair': {
      const offline = offlineSlots(player.armour);
      if (offline.length === 0) {
        mendPips(player.armour, armour.pips, armour);
        return;
      }
      const slot = offline[run.loot.int(0, offline.length - 1)];
      player.armour.offline[slot] = false;
      if (player.armour.lastLost === slot) player.armour.lastLost = null;
      mendPips(player.armour, tuning.prizes.repairPips, armour);
      return;
    }
    case 'scrap':
      gainScrap(world, currentSector(world, run).scrap);
      return;
    case null:
      return;
  }
}

/** Added to the sector's number for the generator an elite room's offers come from, apart from the bay's. */
const ELITE_OFFERS = 100;

/**
 * Lays out an elite room's prize: two parts of its tiers for two kinds of
 * slot, side by side where its last enemy fell. Fitting one takes the other away.
 */
export function payElite(world: World, run: Run, at: Point): void {
  layOffers(world, run, {
    source: 'elite',
    rng: streamRng(run.seed, STREAM.offers, ELITE_OFFERS + run.sector),
    places: 2,
    // The first offer is on the floor by the time of the second, so that one moves aside.
    spot: () => freeSpot(world, at),
    sure: true,
  });
}
