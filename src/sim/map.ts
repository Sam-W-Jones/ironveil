import type { Tuning } from '../config/tuning';
import type { Content } from '../data/content';
import type {
  FightKind,
  Grade,
  Point,
  PrizeId,
  RoomKind,
  RoomTemplate,
  SectorDef,
} from '../data/schemas';
import type { Rng } from './rng';
import { turnOf } from './turn';

/**
 * A sector's map (plan, Phase 3, decision 2): rooms on a grid, grown from the
 * run's seed when the sector begins. A start, the sector's fights, a boss,
 * a salvage bay and an elite room. Two rooms side by side on the
 * grid always have a door between them, so the map reads as it plays.
 *
 * The boss, the bay and the elite room touch one other room each, so they are
 * dead ends and can never be walked through by accident. The boss is farther
 * from the start, in doors, than any other room.
 */

/** The four walls of a room. North is the top of the screen. */
export const SIDES = ['north', 'east', 'south', 'west'] as const;
export type Side = (typeof SIDES)[number];

/** The wall you arrive by after leaving through each one. */
export const OPPOSITE: Readonly<Record<Side, Side>> = {
  north: 'south',
  east: 'west',
  south: 'north',
  west: 'east',
};

/** The way out through each wall. */
export const OUTWARD: Readonly<Record<Side, Point>> = {
  north: { x: 0, y: -1 },
  east: { x: 1, y: 0 },
  south: { x: 0, y: 1 },
  west: { x: -1, y: 0 },
};

/** One step on the grid through each wall. y runs down, as in a room. */
const STEP: Readonly<Record<Side, { readonly x: number; readonly y: number }>> = {
  north: { x: 0, y: -1 },
  east: { x: 1, y: 0 },
  south: { x: 0, y: 1 },
  west: { x: -1, y: 0 },
};

/** How a layout is turned over in a room: see turn.ts. */
export interface Turn {
  /** Left to right. */
  readonly flipX: boolean;
  /** Top to bottom. */
  readonly flipY: boolean;
}

/** A room as its layout is drawn in rooms.json. */
export const NO_TURN: Turn = { flipX: false, flipY: false };

/** A room's place in its map's `rooms`. The start is always 0. */
export type RoomId = number;

export interface MapRoom {
  readonly id: RoomId;
  readonly kind: RoomKind;
  /** Its square on the grid. The map's top left is (0, 0). */
  readonly x: number;
  readonly y: number;
  /** Its layout, from rooms.json. */
  readonly templateId: string;
  /** Which way its layout is turned over. Only a plain fight and an elite room are: see turn.ts. */
  readonly turn: Turn;
  /** Its fight, from encounters.json. Null in the start and the bay. */
  readonly encounterId: string | null;
  /** How hard its fight is for the sector. Null in any room but a plain fight. */
  readonly grade: Grade | null;
  /** What winning its fight pays. Null in any room but a plain fight: an elite room and a boss pay their own. */
  readonly prize: PrizeId | null;
  /** The room behind each wall that has a door. */
  readonly doors: Readonly<Partial<Record<Side, RoomId>>>;
}

export interface SectorMap {
  readonly sectorId: string;
  /** By id. */
  readonly rooms: readonly MapRoom[];
  /** The grid's size, in rooms. */
  readonly cols: number;
  readonly rows: number;
}

/** The chances that shape a map: see runTuning.ts. */
export type MapSettings = Pick<Tuning['run'], 'mapBranch' | 'mapLoop' | 'turnChance'>;

/** A room while the map grows: its square, before it has doors or a layout. */
interface Cell {
  readonly kind: RoomKind;
  readonly x: number;
  readonly y: number;
}

/** An empty square a room could go in, and the rooms it would touch. */
interface Spot {
  readonly x: number;
  readonly y: number;
  readonly beside: readonly Cell[];
}

/**
 * How many maps to try before giving up. A map fails when there is no free
 * square for the boss beyond its farthest fight, which is rare, so in
 * practice the second or third try works.
 */
const MAP_TRIES = 200;

/**
 * Grows one sector's map. The same generators, sector and content always give
 * the same map. `turns` has its own generator, so that how rooms are turned
 * never changes the map's shape. Without one, no room is turned.
 */
export function growSectorMap(
  rng: Rng,
  sector: SectorDef,
  content: Content,
  settings: MapSettings,
  turns?: Rng,
): SectorMap {
  for (let tries = 0; tries < MAP_TRIES; tries++) {
    const cells = growCells(rng, sector.fights, settings);
    if (cells) return furnish(rng, cells, sector, content, settings, turns);
  }
  throw new Error(`no map found for sector "${sector.id}"`);
}

/** The templates a sector uses for one kind of room. */
export const templatesFor = (
  sector: SectorDef,
  kind: RoomKind,
  rooms: ReadonlyMap<string, RoomTemplate>,
): string[] => sector.rooms.filter((id) => rooms.get(id)?.kinds.includes(kind));

/** The squares of a map, the start first, or null if the dead ends do not fit. */
function growCells(rng: Rng, fights: number, settings: MapSettings): Cell[] | null {
  const cells: Cell[] = [{ kind: 'start', x: 0, y: 0 }];
  const add = (kind: RoomKind, spots: readonly Spot[]): boolean => {
    if (spots.length === 0) return false;
    const { x, y } = spots[rng.int(0, spots.length - 1)];
    cells.push({ kind, x, y });
    return true;
  };
  for (let n = 0; n < fights; n++) {
    const spots = openSpots(cells);
    const loops = spots.filter(({ beside }) => beside.length > 1);
    const single = spots.filter(({ beside }) => beside.length === 1);
    const last = cells[cells.length - 1];
    const from = rng.next() < settings.mapBranch ? cells[rng.int(0, cells.length - 1)] : last;
    const near = single.filter(({ beside }) => beside[0] === from);
    // In order of preference. There is always a single one: past the edge.
    if (rng.next() < settings.mapLoop && add('fight', loops)) continue;
    if (!add('fight', near)) add('fight', single);
  }
  // Dead ends change no distance, so these hold for the rest of the map.
  const distance = distances(cells);
  const farthest = Math.max(...distance.values());
  /** Empty squares that touch one room only: one that is not a dead end, and passes the test. */
  const deadEnds = (suits: (beside: Cell) => boolean): Spot[] =>
    openSpots(cells).filter(({ beside: [one, two] }) => !two && distance.has(one) && suits(one));
  if (
    !add(
      'boss',
      deadEnds((cell) => distance.get(cell) === farthest),
    )
  )
    return null;
  // Not beyond the farthest fight, so the boss alone is farthest. And not
  // off the start, unless there is nowhere else.
  const nearer = (cell: Cell): boolean => distance.get(cell)! < farthest;
  for (const kind of ['bay', 'elite'] as const) {
    const inner = deadEnds((cell) => cell.kind !== 'start' && nearer(cell));
    if (!add(kind, inner) && !add(kind, deadEnds(nearer))) return null;
  }
  return cells;
}

/** Every empty square beside a room, with the rooms it would touch, in a fixed order. */
function openSpots(cells: readonly Cell[]): Spot[] {
  const spots: Spot[] = [];
  for (const cell of cells) {
    for (const side of SIDES) {
      const x = cell.x + STEP[side].x;
      const y = cell.y + STEP[side].y;
      if (cellAt(cells, x, y) || spots.some((spot) => spot.x === x && spot.y === y)) continue;
      spots.push({ x, y, beside: neighbours(cells, x, y) });
    }
  }
  return spots;
}

/** How many doors each room is from the start. */
function distances(cells: readonly Cell[]): Map<Cell, number> {
  const distance = new Map<Cell, number>([[cells[0], 0]]);
  // A map gives its entries in the order they were added, those added on the
  // way included, so this walks outward from the start.
  for (const [cell, doors] of distance) {
    for (const next of neighbours(cells, cell.x, cell.y)) {
      if (!distance.has(next)) distance.set(next, doors + 1);
    }
  }
  return distance;
}

function neighbours(cells: readonly Cell[], x: number, y: number): Cell[] {
  return SIDES.flatMap((side) => cellAt(cells, x + STEP[side].x, y + STEP[side].y) ?? []);
}

function cellAt(cells: readonly Cell[], x: number, y: number): Cell | undefined {
  return cells.find((cell) => cell.x === x && cell.y === y);
}

/** The order layouts are dealt in: the rooms that suit few layouts first, so a plain fight does not use up the only ones they may have. */
const DEAL_ORDER: readonly RoomKind[] = ['elite', 'boss', 'bay', 'start', 'fight'];

/** Gives every square its doors, its layout, the way it is turned and its fight. */
function furnish(
  rng: Rng,
  cells: readonly Cell[],
  sector: SectorDef,
  content: Content,
  settings: MapSettings,
  turns?: Rng,
): SectorMap {
  const left = Math.min(...cells.map(({ x }) => x));
  const top = Math.min(...cells.map(({ y }) => y));
  const distance = distances(cells);
  const toBoss = distance.get(cells.find(({ kind }) => kind === 'boss')!)!;
  const layoutUses = new Map<string, number>();
  const fightUses = new Map<string, number>();
  const doorsOf = (cell: Cell): Partial<Record<Side, RoomId>> => {
    const doors: Partial<Record<Side, RoomId>> = {};
    for (const side of SIDES) {
      const next = cells.findIndex(
        (other) => other.x === cell.x + STEP[side].x && other.y === cell.y + STEP[side].y,
      );
      if (next >= 0) doors[side] = next;
    }
    return doors;
  };
  const doors = cells.map(doorsOf);
  // Never the layout of a room next door, so no two running are the same.
  const layouts: string[] = [];
  const order = cells
    .map((cell, id) => ({ id, rank: DEAL_ORDER.indexOf(cell.kind) }))
    .sort((a, b) => a.rank - b.rank || a.id - b.id);
  for (const { id } of order) {
    const beside = Object.values(doors[id]).map((next) => layouts[next]);
    const suits = templatesFor(sector, cells[id].kind, content.rooms);
    const fresh = suits.filter((layout) => !beside.includes(layout));
    layouts[id] = pickLeastUsed(rng, fresh.length > 0 ? fresh : suits, layoutUses);
  }
  const rooms: MapRoom[] = cells.map((cell, id) => {
    const { kind } = cell;
    const grade = kind === 'fight' ? gradeAt(distance.get(cell)!, toBoss) : null;
    return {
      id,
      kind,
      x: cell.x - left,
      y: cell.y - top,
      templateId: layouts[id],
      turn: turns ? turnOf(turns, kind, settings.turnChance) : NO_TURN,
      encounterId:
        kind === 'start' || kind === 'bay'
          ? null
          : // A new fight of the next grade is better than one of this grade again.
            pickLeastUsed(rng, encountersFor(sector, kind), fightUses, (fresh) =>
              grade === null ? fresh : nearestGrade(fresh, grade, content),
            ),
      grade,
      prize: null,
      doors: doors[id],
    };
  });
  return {
    sectorId: sector.id,
    rooms,
    cols: Math.max(...rooms.map(({ x }) => x)) + 1,
    rows: Math.max(...rooms.map(({ y }) => y)) + 1,
  };
}

/** A plain fight's grade by how far along the way to the boss it stands: the nearest third is 1, the farthest 3. */
export function gradeAt(doors: number, toBoss: number): Grade {
  return Math.min(3, Math.max(1, Math.ceil((3 * doors) / toBoss))) as Grade;
}

/** The fights a room of this kind may have. */
const encountersFor = (sector: SectorDef, kind: FightKind): readonly string[] =>
  kind === 'boss' ? [sector.bossEncounterId] : sector.encounters[kind];

/** Those of the fights nearest a grade, and the lower of two as near. */
function nearestGrade(ids: readonly string[], grade: Grade, content: Content): string[] {
  const gradeOf = (id: string): number => content.encounters.get(id)?.grade ?? 1;
  const gap = Math.min(...ids.map((id) => Math.abs(gradeOf(id) - grade)));
  const near = ids.filter((id) => Math.abs(gradeOf(id) - grade) === gap);
  const lowest = Math.min(...near.map(gradeOf));
  return near.filter((id) => gradeOf(id) === lowest);
}

/**
 * One of the ids used least so far in this map, so nothing comes twice until
 * everything has come once. `among` narrows those down to the ones that suit.
 */
function pickLeastUsed(
  rng: Rng,
  ids: readonly string[],
  uses: Map<string, number>,
  among = (fresh: readonly string[]): readonly string[] => fresh,
): string {
  const used = (id: string): number => uses.get(id) ?? 0;
  const least = Math.min(...ids.map(used));
  const fresh = among(ids.filter((id) => used(id) === least));
  const id = fresh[rng.int(0, fresh.length - 1)];
  uses.set(id, least + 1);
  return id;
}
