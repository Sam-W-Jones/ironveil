import { defaultTuning } from '../../src/config/tuning';
import { loadBuiltInContent } from '../../src/data/content';
import type { Point, Rect } from '../../src/data/schemas';
import type { Arena } from '../../src/sim/arena';
import { DEFAULT_BUILD_ID, mechStats, type Build } from '../../src/sim/build';
import type { DashSettings } from '../../src/sim/dash';
import {
  createPlayer,
  stepPlayer,
  type Player,
  type PlayerInput,
  type PlayerSettings,
} from '../../src/sim/player';
import { STEPS_PER_SECOND } from '../../src/sim/time';

/** Shared by the player tests: a small room and ways to drive the mech in it. */

const content = loadBuiltInContent();

/** The build every run starts with. */
export const START_BUILD: Build = content.builds.get(DEFAULT_BUILD_ID)!.slots;

/** A mech with the starting build, standing at `start`. */
export const spawn = (start: Point): Player => createPlayer(start, START_BUILD);

/** The starting build's numbers, with some player and dash values changed. */
export function tuned(
  player: Partial<PlayerSettings['player']> = {},
  dash: Partial<DashSettings> = {},
): PlayerSettings {
  const start = mechStats(START_BUILD, content, defaultTuning());
  return {
    player: { ...start.player, ...player },
    dash: { ...start.dash, ...dash },
    armour: start.armour,
  };
}

export const settings = tuned({ moveSpeed: 240, bodyRadius: 10 });
/** Pixels per step at the test speed. */
export const perStep = settings.player.moveSpeed / STEPS_PER_SECOND;

/** The floor of the test room: 400 × 300 with 20 px walls. */
export const FLOOR: Rect = { x: 20, y: 20, w: 360, h: 260 };

/** The test room with the given cover. */
export function arena(cover: Rect[] = []): Arena {
  return { width: 400, height: 300, floor: { ...FLOOR }, walls: [], cover, crates: [] };
}

export const move = (moveX: number, moveY: number, dash = false): PlayerInput => ({
  moveX,
  moveY,
  aimAt: null,
  dash,
  fire: false,
  ability: false,
  interact: false,
  pickSlot: null,
  slotStep: 0,
  browse: 0,
  remove: false,
  strip: false,
  upgrade: null,
  confirm: false,
  leave: false,
});

export function run(
  player: Player,
  input: PlayerInput,
  steps: number,
  room = arena(),
  s: PlayerSettings = settings,
  afterEach?: () => void,
): Player {
  for (let i = 0; i < steps; i++) {
    stepPlayer(player, input, room, s);
    afterEach?.();
  }
  return player;
}

/**
 * How far a body reaches into a block, worked out here rather than with
 * src/sim/collision.ts so the tests do not trust the code they check. A
 * centre inside the block counts as infinitely deep.
 */
export function reach(pos: { x: number; y: number }, radius: number, block: Rect): number {
  const inside =
    pos.x > block.x && pos.x < block.x + block.w && pos.y > block.y && pos.y < block.y + block.h;
  if (inside) return Infinity;
  const nearestX = Math.min(Math.max(pos.x, block.x), block.x + block.w);
  const nearestY = Math.min(Math.max(pos.y, block.y), block.y + block.h);
  return radius - Math.hypot(pos.x - nearestX, pos.y - nearestY);
}

/** Whether a body is on the floor and clear of every block, give or take rounding. */
export function fitsIn(room: Arena, pos: { x: number; y: number }, radius: number): boolean {
  const { floor } = room;
  const slack = 1e-6;
  const onFloor =
    pos.x - radius >= floor.x - slack &&
    pos.x + radius <= floor.x + floor.w + slack &&
    pos.y - radius >= floor.y - slack &&
    pos.y + radius <= floor.y + floor.h + slack;
  return onFloor && room.cover.every((block) => reach(pos, radius, block) <= slack);
}
