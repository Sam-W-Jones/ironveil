import * as z from 'zod';
import {
  ARRIVAL_CLEARANCE,
  DOOR_CLEAR_DEPTH,
  DOOR_CLEAR_WIDTH,
  MIN_BLOCK_SIZE,
} from '../sim/limits';

/**
 * The shapes of rooms: the sandbox's own room (room.json) and the templates
 * a run is made of (rooms.json). schemas.ts passes these on, so the rest of
 * the game reads every shape from there.
 */

/** An axis-aligned rectangle in room coordinates, in pixels. */
export const RectSchema = z.strictObject({
  x: z.number(),
  y: z.number(),
  w: z.number().positive(),
  h: z.number().positive(),
});
export type Rect = z.infer<typeof RectSchema>;

/** A point in room coordinates, in pixels. */
export const PointSchema = z.strictObject({ x: z.number(), y: z.number() });
export type Point = z.infer<typeof PointSchema>;

/**
 * One room: its size, the thickness of the walls around its edge, the cover
 * blocks inside and where the player starts.
 */
export const RoomDefSchema = z
  .strictObject({
    id: z.string().min(1),
    width: z.number().positive(),
    height: z.number().positive(),
    wallThickness: z.number().min(MIN_BLOCK_SIZE),
    cover: z.array(RectSchema),
    /** Added in Phase 9: blocks that stop shots as cover does, until enough of them have hit. */
    crates: z.array(RectSchema).optional(),
    /** Added in Phase 1: the centre of the player's mech at the start. In a run, where the lift sets it down. */
    playerStart: PointSchema,
    /** Added in Phase 3: a salvage bay's bench, which is solid, and the stands its three parts lie on. */
    bay: z.strictObject({ bench: RectSchema, stands: z.array(PointSchema).length(3) }).optional(),
    /** Added in Phase 3: the centre of a boss room's lift, which opens once the boss is dead. */
    lift: PointSchema.optional(),
  })
  .superRefine((room, ctx) => {
    const inner = room.wallThickness;
    const refuse = (path: (string | number)[], message: string): void =>
      ctx.addIssue({ code: 'custom', path, message });
    const inside = (block: Rect): boolean =>
      block.x >= inner &&
      block.y >= inner &&
      block.x + block.w <= room.width - inner &&
      block.y + block.h <= room.height - inner;
    const checkBlock = (block: Rect, path: (string | number)[], name: string): void => {
      if (block.w < MIN_BLOCK_SIZE || block.h < MIN_BLOCK_SIZE) {
        refuse(path, `${name} must be at least ${MIN_BLOCK_SIZE} px on each side`);
      }
      if (!inside(block)) refuse(path, `${name} must sit inside the walls`);
    };
    const crates = room.crates ?? [];
    room.cover.forEach((block, i) => checkBlock(block, ['cover', i], 'cover blocks'));
    crates.forEach((block, i) => checkBlock(block, ['crates', i], 'crates'));
    if (room.bay) checkBlock(room.bay.bench, ['bay', 'bench'], 'the bench');
    if (room.width <= 2 * inner || room.height <= 2 * inner) {
      ctx.addIssue({ code: 'custom', message: 'the walls leave no floor' });
    }
    const start = room.playerStart;
    const onFloor =
      start.x > inner &&
      start.y > inner &&
      start.x < room.width - inner &&
      start.y < room.height - inner;
    if (!onFloor || [...room.cover, ...crates].some((block) => distanceTo(block, start) === 0)) {
      refuse(['playerStart'], 'the player must start on the floor, outside the cover');
    }
  });
export type RoomDef = z.infer<typeof RoomDefSchema>;

/**
 * How many crates a layout of the game has, and how long a side of one is:
 * pale thin boxes, about the size of a mech's foot. Only the most is held in
 * the schema, so that a test may build a room with one; the layouts test holds the least.
 */
export const CRATES_PER_ROOM = { least: 2, most: 6 } as const;
export const CRATE_SIDE = { least: 40, most: 90 } as const;
/** The most crates a room that may be a run's first has: nothing shoots there, so a player can learn what they are. */
export const CRATES_IN_START = 2;

/** The kinds of room a sector's map is made of: see src/sim/map.ts. */
export const RoomKindSchema = z.enum(['start', 'fight', 'elite', 'bay', 'boss']);
export type RoomKind = z.infer<typeof RoomKindSchema>;

/**
 * A room of a run. Any template can have a door in the middle of any wall,
 * so its cover keeps clear of all four, and of every place a mech stands to
 * do something: where the lift sets it down, the stands and the lift.
 */
export const RoomTemplateSchema = RoomDefSchema.safeExtend({
  /** The kinds of room it suits. */
  kinds: z.array(RoomKindSchema).min(1),
}).superRefine((room, ctx) => {
  const refuse = (path: (string | number)[], message: string): void =>
    ctx.addIssue({ code: 'custom', path, message });
  if (room.kinds.includes('bay') !== (room.bay !== undefined)) {
    refuse(['bay'], 'a room of kind "bay" has a bench and stands, and no other room does');
  }
  if (room.kinds.includes('boss') !== (room.lift !== undefined)) {
    refuse(['lift'], 'a room of kind "boss" has a lift, and no other room does');
  }
  // Its bench or lift would be there, and work, in any other kind of room.
  if ((room.bay || room.lift) && room.kinds.length > 1) {
    refuse(['kinds'], 'a bay or a boss room suits that kind alone');
  }
  const crates = room.crates ?? [];
  if (crates.length > 0) {
    if (crates.length > CRATES_PER_ROOM.most) {
      refuse(['crates'], `a room has at most ${CRATES_PER_ROOM.most} crates`);
    }
    if (room.kinds.includes('bay') || room.kinds.includes('boss')) {
      refuse(['crates'], 'a bay or a boss room has no crates');
    }
    if (room.kinds.includes('start') && crates.length > CRATES_IN_START) {
      refuse(['crates'], `a room that may be the first has at most ${CRATES_IN_START} crates`);
    }
  }
  crates.forEach((crate, i) => {
    const { least, most } = CRATE_SIDE;
    if ([crate.w, crate.h].some((side) => side < least || side > most)) {
      refuse(['crates', i], `a crate is from ${least} to ${most} px on each side`);
    }
    // They may touch, as a crate that stands in a wall does, but not share floor.
    if ([...room.cover, ...crates.slice(0, i)].some((other) => rectsMeet(crate, other))) {
      refuse(['crates', i], 'a crate overlaps other cover');
    }
  });
  const solid: [Rect, (string | number)[]][] = room.cover.map((block, i) => [block, ['cover', i]]);
  crates.forEach((block, i) => solid.push([block, ['crates', i]]));
  if (room.bay) solid.push([room.bay.bench, ['bay', 'bench']]);
  const spots = [room.playerStart, ...(room.bay?.stands ?? []), ...(room.lift ? [room.lift] : [])];
  const floor = room.wallThickness + ARRIVAL_CLEARANCE;
  for (const { x, y } of spots) {
    if (x < floor || y < floor || x > room.width - floor || y > room.height - floor) {
      refuse([], `(${x}, ${y}) must be ${ARRIVAL_CLEARANCE} px clear of the walls`);
    }
  }
  for (const [block, path] of solid) {
    if (doorClearings(room).some((clearing) => rectsMeet(block, clearing))) {
      refuse(path, 'this blocks a door: every wall may have one in its middle');
    }
    if (spots.some((spot) => distanceTo(block, spot) < ARRIVAL_CLEARANCE)) {
      refuse(path, `this is less than ${ARRIVAL_CLEARANCE} px from a place a mech must stand`);
    }
  }
});
export type RoomTemplate = z.infer<typeof RoomTemplateSchema>;

/** The floor in front of each wall's middle that a template keeps clear: north, east, south and west. */
export function doorClearings(room: {
  readonly width: number;
  readonly height: number;
  readonly wallThickness: number;
}): Rect[] {
  const { width, height, wallThickness: t } = room;
  const w = DOOR_CLEAR_WIDTH;
  const d = DOOR_CLEAR_DEPTH;
  return [
    { x: (width - w) / 2, y: t, w, h: d },
    { x: width - t - d, y: (height - w) / 2, w: d, h: w },
    { x: (width - w) / 2, y: height - t - d, w, h: d },
    { x: t, y: (height - w) / 2, w: d, h: w },
  ];
}

/** How far a point is from a rectangle: 0 on its edge or inside it. */
function distanceTo(block: Rect, { x, y }: Point): number {
  const dx = Math.max(block.x - x, 0, x - block.x - block.w);
  const dy = Math.max(block.y - y, 0, y - block.y - block.h);
  return Math.hypot(dx, dy);
}

/** Whether two rectangles overlap. Touching edges do not count. */
function rectsMeet(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}
