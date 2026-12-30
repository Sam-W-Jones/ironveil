import { tuningSpec } from '../../src/config/tuning';
import { loadBuiltInContent } from '../../src/data/content';
import type { Rect, RoomTemplate } from '../../src/data/schemas';
import { buildArena, type Arena } from '../../src/sim/arena';
import { bodyFits } from '../../src/sim/body';
import { touchesSolid } from '../../src/sim/bullets';
import { FLOW_CELL_SIZE } from '../../src/sim/limits';
import type { Turn } from '../../src/sim/map';
import { turnRoom } from '../../src/sim/turn';

/** Shared by the tests of room layouts (plan, Phase 9): what a layout is made of, and how a body can move in it. */

export const content = loadBuiltInContent();
export const rooms: readonly RoomTemplate[] = [...content.rooms.values()];

/** The layouts a plain fight or an elite room may have. */
export const fightRooms = rooms.filter(({ kinds }) =>
  kinds.some((k) => k === 'fight' || k === 'elite'),
);

/** The ten that Phase 9 added for fights, which are held to more than the rest. */
export const NEW_LAYOUTS = [
  'split-wall',
  'maze-corner',
  'lopsided-ring',
  'gate-rooms',
  'stepped-diagonals',
  'block-island',
  'two-hooks',
  'comb',
  'zigzag-lane',
  'heavy-corner',
];

/** All four ways a layout may be turned. */
export const TURNS: readonly Turn[] = [
  { flipX: false, flipY: false },
  { flipX: true, flipY: false },
  { flipX: false, flipY: true },
  { flipX: true, flipY: true },
];
export const turnName = ({ flipX, flipY }: Turn): string =>
  flipX
    ? flipY
      ? 'turned both ways'
      : 'turned left to right'
    : flipY
      ? 'turned top to bottom'
      : 'as drawn';

/** Every list of crates that may be broken in a room, by place in its list: the room whole, bare, and all between. */
export function brokenSets(room: RoomTemplate): number[][] {
  const count = room.crates?.length ?? 0;
  return Array.from({ length: 2 ** count }, (_, bits) =>
    Array.from({ length: count }, (_, i) => i).filter((i) => bits & (1 << i)),
  );
}

/** The arena of a layout turned, with some of its crates broken. */
export const arenaOf = (room: RoomTemplate, turn: Turn, broken: readonly number[] = []): Arena =>
  buildArena(turnRoom(room, turn), broken);

/** The radius of every body of the common kind that walks: the mech at its default size, and the enemies that are not bosses. */
export const WALKERS: readonly number[] = [
  ...new Set([
    tuningSpec.player.bodyRadius.value,
    16,
    ...[...content.enemies.values()].filter((def) => def.rank !== 'boss').map((def) => def.radius),
  ]),
].sort((a, b) => a - b);

/** Whether a gap the grid of flow.ts takes a body through is certain: it has a cell middle that clears both sides, wherever the gap lies. */
export const SURE_GAP = (radius: number): number => 2 * radius + FLOW_CELL_SIZE;

/** The points a body of `radius` can stand on, in a grid `gap` apart across the floor, as columns by rows. */
export function standable(arena: Arena, radius: number, gap: number) {
  const { floor } = arena;
  const cols = Math.floor(floor.w / gap) + 1;
  const rows = Math.floor(floor.h / gap) + 1;
  const fits = new Uint8Array(cols * rows);
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const at = { x: floor.x + col * gap, y: floor.y + row * gap };
      fits[row * cols + col] = bodyFits(at, radius, arena) ? 1 : 0;
    }
  }
  return {
    cols,
    rows,
    fits,
    at: (cell: number) => ({
      x: floor.x + (cell % cols) * gap,
      y: floor.y + Math.floor(cell / cols) * gap,
    }),
  };
}

/** The cells of a grid that are set, in separate pieces: each a list of cells, the largest first. */
export function pieces(cols: number, rows: number, set: Uint8Array): number[][] {
  const seen = new Uint8Array(set.length);
  const found: number[][] = [];
  for (let from = 0; from < set.length; from++) {
    if (!set[from] || seen[from]) continue;
    const piece = [from];
    seen[from] = 1;
    for (let k = 0; k < piece.length; k++) {
      const cell = piece[k];
      const col = cell % cols;
      const next = [
        cell >= cols ? cell - cols : -1,
        col < cols - 1 ? cell + 1 : -1,
        cell < cols * (rows - 1) ? cell + cols : -1,
        col > 0 ? cell - 1 : -1,
      ];
      for (const other of next) {
        if (other < 0 || !set[other] || seen[other]) continue;
        seen[other] = 1;
        piece.push(other);
      }
    }
    found.push(piece);
  }
  return found.sort((a, b) => b.length - a.length);
}

/** The cells of the grid flow.ts lays over a room that a body of `radius` can have the middle of: the same test, cell for cell. */
export function flowCells(arena: Arena, radius: number) {
  const cols = Math.max(1, Math.ceil(arena.floor.w / FLOW_CELL_SIZE));
  const rows = Math.max(1, Math.ceil(arena.floor.h / FLOW_CELL_SIZE));
  const free = new Uint8Array(cols * rows);
  for (let cell = 0; cell < free.length; cell++) {
    const x = arena.floor.x + ((cell % cols) + 0.5) * FLOW_CELL_SIZE;
    const y = arena.floor.y + (Math.floor(cell / cols) + 0.5) * FLOW_CELL_SIZE;
    free[cell] = touchesSolid(x, y, radius, arena) ? 0 : 1;
  }
  return { cols, rows, free };
}

/** The share of a room's floor under its cover and crates, inside the walls. */
export function coverShare(room: RoomTemplate): number {
  const area = (room.width - 2 * room.wallThickness) * (room.height - 2 * room.wallThickness);
  const under = [...room.cover, ...(room.crates ?? [])].reduce((sum, { w, h }) => sum + w * h, 0);
  return under / area;
}

/** A layout as a sorted list of its blocks, to compare with another. */
export const shapeOf = (room: RoomTemplate): string =>
  JSON.stringify([
    room.width,
    room.height,
    [...room.cover, ...(room.crates ?? [])]
      .map(({ x, y, w, h }: Rect) => [x, y, w, h])
      .sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2] || a[3] - b[3]),
  ]);
