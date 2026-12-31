import type { Tuning } from '../config/tuning';
import type { Point, Rect } from '../data/schemas';
import type { Arena } from './arena';
import type { Run } from './runState';
import { OUTWARD, SIDES, type MapRoom, type RoomId, type Side } from './map';
import type { PlayerInput } from './player';
import { stepsIn } from './time';
import type { World } from './world';

/**
 * Doors (plan, Phase 3, decision 4). They do not cut the walls: a mech never
 * leaves the floor's rectangle. An open door is a zone, a strip of floor
 * against the middle of a wall, and moving the mech's centre onto it leaves
 * the room. What happens then is in run.ts.
 */

/**
 * Whether the room's doors are shut: from the step you enter a room whose
 * fight is still to be won, until it is. A start, a bay and a room already
 * won are never. This is the one place that says so.
 */
export function isLocked(run: Run): boolean {
  return run.map.rooms[run.roomId]?.encounterId != null && !run.rooms[run.roomId]?.cleared;
}

/** The step, counted from your coming in, at which the first door's bars meet: its sound, and the shake. */
export const slamStep = ({ slamMs, barMs }: Pick<Tuning['run'], 'slamMs' | 'barMs'>): number =>
  Math.ceil(stepsIn(slamMs + barMs));

/** Steps since the first door slammed, or null while none has, or in a room with none to slam. */
export function slamAge(run: Run, settings: Tuning['run']): number | null {
  const age = run.sinceEntry - slamStep(settings);
  return isLocked(run) && age >= 0 ? age : null;
}

/**
 * Counts the time since you came in, and slams the doors of a room whose fight
 * is still to be won, once, a moment into it. They are locked from the step
 * you came in: this is only when they are seen and heard to be.
 */
export function stepLock(world: World, run: Run): void {
  if (isLocked(run) && run.sinceEntry === slamStep(world.tuning.run)) world.tally.doorSlams += 1;
  run.sinceEntry += 1;
}

/** Whether the mech is being pushed against the wall that this door is in. */
export const pushesOut = ({ moveX, moveY }: PlayerInput, side: Side): boolean =>
  moveX * OUTWARD[side].x + moveY * OUTWARD[side].y > 0.5;

/** A push at a locked door: heard and seen, but never more often than the tuning allows. */
export function knockAt(world: World, run: Run, side: Side): void {
  if (run.knockAge < stepsIn(world.tuning.run.knockGapMs)) return;
  run.knockAge = 0;
  run.knockSide = side;
  world.tally.doorKnocks += 1;
}

/** One of the current room's doors, for drawing. */
export interface DoorZone {
  readonly side: Side;
  /** The strip of floor that is the way out. */
  readonly rect: Rect;
  /** The room behind it. */
  readonly to: RoomId;
  /** Whether a fight holds it shut. */
  readonly locked: boolean;
  /** Whether you came into this room by it. */
  readonly cameBy: boolean;
}

type DoorSettings = Pick<Tuning['run'], 'doorWidth' | 'doorDepth'>;

/** The current room's doors. None in the sandbox. It makes new objects, so it is for drawing, not for every step. */
export function doorZones(world: World): DoorZone[] {
  const { run, arena, tuning } = world;
  if (!run) return [];
  const { doors } = run.map.rooms[run.roomId];
  return SIDES.flatMap((side) => {
    const to = doors[side];
    if (to === undefined) return [];
    const rect = zoneRect(arena, side, tuning.run);
    return { side, rect, to, locked: isLocked(run), cameBy: run.cameBy === side };
  });
}

/** Where the door in one wall is, whether or not it has one. */
export function zoneRect(
  { floor }: Arena,
  side: Side,
  { doorWidth: w, doorDepth: d }: DoorSettings,
): Rect {
  const x = floor.x + (floor.w - w) / 2;
  const y = floor.y + (floor.h - w) / 2;
  switch (side) {
    case 'north':
      return { x, y: floor.y, w, h: d };
    case 'south':
      return { x, y: floor.y + floor.h - d, w, h: d };
    case 'west':
      return { x: floor.x, y, w: d, h: w };
    case 'east':
      return { x: floor.x + floor.w - d, y, w: d, h: w };
  }
}

/** The wall whose door zone a point is on, or null for none. It makes no garbage. */
export function sideAt(
  { floor }: Arena,
  room: MapRoom,
  { x, y }: Point,
  { doorWidth, doorDepth }: DoorSettings,
): Side | null {
  const overX = Math.abs(x - floor.x - floor.w / 2) <= doorWidth / 2;
  const overY = Math.abs(y - floor.y - floor.h / 2) <= doorWidth / 2;
  const { doors } = room;
  if (overX) {
    if (doors.north !== undefined && y - floor.y <= doorDepth) return 'north';
    if (doors.south !== undefined && floor.y + floor.h - y <= doorDepth) return 'south';
  }
  if (overY) {
    if (doors.west !== undefined && x - floor.x <= doorDepth) return 'west';
    if (doors.east !== undefined && floor.x + floor.w - x <= doorDepth) return 'east';
  }
  return null;
}

/** Where the mech stands when it comes in by one wall, and the way it faces: into the room. */
export function arrivalAt({ floor }: Arena, side: Side, inset: number): Point & { aim: number } {
  const x = floor.x + floor.w / 2;
  const y = floor.y + floor.h / 2;
  switch (side) {
    case 'north':
      return { x, y: floor.y + inset, aim: Math.PI / 2 };
    case 'south':
      return { x, y: floor.y + floor.h - inset, aim: -Math.PI / 2 };
    case 'west':
      return { x: floor.x + inset, y, aim: 0 };
    case 'east':
      return { x: floor.x + floor.w - inset, y, aim: Math.PI };
  }
}
