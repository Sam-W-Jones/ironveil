import type { Rect, RoomDef } from '../data/schemas';

/** The room as the simulation sees it: solid rectangles in room coordinates. */
export interface Arena {
  readonly width: number;
  readonly height: number;
  /** The open floor inside the walls. */
  readonly floor: Rect;
  /** Top, bottom, left and right, in that order. */
  readonly walls: readonly Rect[];
  readonly cover: readonly Rect[];
}

/** Builds the arena from a room's data: four walls around the edge, plus its cover. */
export function buildArena(room: RoomDef): Arena {
  const { width, height, wallThickness: t } = room;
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
    cover: room.cover.map((block) => ({ ...block })),
  };
}
