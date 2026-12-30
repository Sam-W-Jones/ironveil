import type { Rect, RoomDef } from '../data/schemas';

/** The room as the simulation sees it: solid rectangles in room coordinates. */
export interface Arena {
  readonly width: number;
  readonly height: number;
  /** The open floor inside the walls. */
  readonly floor: Rect;
  /**
   * Top, bottom, left and right, in that order. An arena that only lost a
   * crate keeps this very list, so the stage can tell it from another room.
   */
  readonly walls: readonly Rect[];
  /** All that is solid inside the walls: the cover, a bay's bench and the crates that still stand. */
  readonly cover: readonly Rect[];
  /** Of those, the salvage bay's bench: it stops mechs and bullets as cover does. */
  readonly bench?: Rect;
  /** Of those, the crates. */
  readonly crates: readonly Rect[];
}

/**
 * Builds the arena from a room's data: four walls around the edge, plus its
 * cover, its bench and its crates, but for those that are `broken`, by their
 * place in the data.
 */
export function buildArena(room: RoomDef, broken: readonly number[] = []): Arena {
  const { width, height, wallThickness: t } = room;
  const cover = room.cover.map((block) => ({ ...block }));
  const bench = room.bay && { ...room.bay.bench };
  if (bench) cover.push(bench);
  const crates = (room.crates ?? [])
    .filter((_, i) => !broken.includes(i))
    .map((block) => ({ ...block }));
  return {
    width,
    height,
    floor: { x: t, y: t, w: width - 2 * t, h: height - 2 * t },
    walls: [
      { x: 0, y: 0, w: width, h: t },
      { x: 0, y: height - t, w: width, h: t },
      { x: 0, y: t, w: t, h: height - 2 * t },
      { x: width - t, y: t, w: t, h: height - 2 * t },
    ],
    cover: [...cover, ...crates],
    bench,
    crates,
  };
}

/** The same arena without one of its crates. */
export function withoutCrate(arena: Arena, crate: Rect): Arena {
  const stands = (block: Rect): boolean => block !== crate;
  return { ...arena, cover: arena.cover.filter(stands), crates: arena.crates.filter(stands) };
}

/** What stands for good: all the solid blocks inside the walls but the bench and the crates. */
export const fixedCover = ({ cover, bench, crates }: Arena): Rect[] =>
  cover.filter((block) => block !== bench && !crates.includes(block));

const without = new WeakMap<Arena, Arena>();

/** The arena as a charge sees it, which goes through crates: the same room with none standing. */
export function noCrates(arena: Arena): Arena {
  let open = without.get(arena);
  if (!open) {
    open = {
      ...arena,
      cover: arena.cover.filter((block) => !arena.crates.includes(block)),
      crates: [],
    };
    without.set(arena, open);
  }
  return open;
}
