import type { Tuning } from '../config/tuning';
import type { RoomKind } from '../data/schemas';
import type { Run } from '../sim/runState';

/** The map in the HUD's corner, worked out free of Phaser so that it can be tested. */

/** One room on the map, in the view's pixels. */
export interface MapCell {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly state: 'here' | 'been' | 'unknown';
  /** What to mark it with, or null for a plain room. */
  readonly mark: 'boss' | 'elite' | 'bay' | null;
}

/** A door between two rooms on the map, as a short line. */
export interface MapLink {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

export interface MapPicture {
  readonly cells: readonly MapCell[];
  readonly links: readonly MapLink[];
  /** The foot of the map, for what goes under it. */
  readonly bottom: number;
}

const MARKS: Readonly<Record<RoomKind, MapCell['mark']>> = {
  start: null,
  fight: null,
  elite: 'elite',
  bay: 'bay',
  boss: 'boss',
};

/**
 * The rooms you have been in and those behind their doors. The rest of the
 * sector stays off the map, so it never shows how much is left. It hangs
 * from the top right corner, and `top` leaves room for the sector's name.
 */
export function mapPicture(
  { map, rooms, roomId }: Run,
  { runHud: look, hud, view }: Tuning,
  top: number,
): MapPicture {
  const known = new Set<number>();
  for (const room of map.rooms) {
    if (!rooms[room.id]?.visited) continue;
    known.add(room.id);
    for (const to of Object.values(room.doors)) known.add(to);
  }
  const across = look.roomWidth + look.roomGap;
  const down = look.roomHeight + look.roomGap;
  const left = view.width - hud.margin - map.cols * across + look.roomGap;
  const shown = map.rooms.filter((room) => known.has(room.id));
  // It starts at the top whichever rows are known, so it grows without jumping about.
  const at = (x: number, y: number): { x: number; y: number } => ({
    x: left + x * across,
    y: top + y * down,
  });
  const cells = shown.map((room): MapCell => {
    const been = rooms[room.id]?.visited ?? false;
    return {
      ...at(room.x, room.y),
      width: look.roomWidth,
      height: look.roomHeight,
      state: room.id === roomId ? 'here' : been ? 'been' : 'unknown',
      mark: MARKS[room.kind],
    };
  });
  const links: MapLink[] = [];
  for (const room of shown) {
    const from = at(room.x, room.y);
    const { east, south } = room.doors;
    // Each door is drawn once, from the room to its west or north.
    if (east !== undefined && known.has(east) && seen(room.id, east)) {
      const y = from.y + look.roomHeight / 2;
      links.push({ x0: from.x + look.roomWidth, y0: y, x1: from.x + across, y1: y });
    }
    if (south !== undefined && known.has(south) && seen(room.id, south)) {
      const x = from.x + look.roomWidth / 2;
      links.push({ x0: x, y0: from.y + look.roomHeight, x1: x, y1: from.y + down });
    }
  }
  return { cells, links, bottom: top + map.rows * down - look.roomGap };

  /** You know of a door once you have been in the room on either side of it. */
  function seen(a: number, b: number): boolean {
    return Boolean(rooms[a]?.visited || rooms[b]?.visited);
  }
}
