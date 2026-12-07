import type { Tuning } from '../config/tuning';
import type { Point, Rect } from '../data/schemas';
import type { Arena } from './arena';
import { createArmour, isArmourInvulnerable, type Armour } from './armour';
import {
  isCircleInRect,
  keepCircleInRect,
  overlapDepth,
  overlaps,
  pushCircleOutOfRect,
  TOUCH_TOLERANCE,
  type Position,
} from './collision';
import {
  createDash,
  dashShare,
  dashStepDistance,
  isDashInvulnerable,
  startDashStep,
  type Dash,
} from './dash';
import { MAX_MOVE_PER_PASS } from './limits';
import { STEPS_PER_SECOND } from './time';
import { createWeapon, type Weapon } from './weapon';

/** The player's mech. */
export interface Player {
  /** The mech's centre, in room coordinates. */
  x: number;
  y: number;
  /** Where the centre was before the last step, so drawing can blend the two. */
  prevX: number;
  prevY: number;
  /** The direction the gun points, in radians: 0 is right and positive turns clockwise. */
  aim: number;
  readonly dash: Dash;
  readonly weapon: Weapon;
  readonly armour: Armour;
}

/** What the player asks for in one step. */
export interface PlayerInput {
  /**
   * The direction to move, -1 to 1 on each axis, with y pointing down. A
   * longer vector, such as two keys held for a diagonal, counts as length 1.
   */
  readonly moveX: number;
  readonly moveY: number;
  /** The point to aim at, in room coordinates, or null if there is none yet. */
  readonly aimAt: Point | null;
  /** Whether the dash was pressed since the last step. */
  readonly dash: boolean;
  /** Whether the trigger is held, or was pressed since the last step. */
  readonly fire: boolean;
}

export const NO_INPUT: PlayerInput = {
  moveX: 0,
  moveY: 0,
  aimAt: null,
  dash: false,
  fire: false,
};

/** The tuning groups the player reads. */
export type PlayerTuning = Pick<Tuning, 'player' | 'dash' | 'armour'>;

/** Aims up the screen until the pointer first moves. */
const START_AIM = -Math.PI / 2;

/**
 * Settling pushes the body out of one block at a time and gives up after this
 * many pushes. A body with room to fit settles in two or three. One that is
 * still pushing is being squeezed into a gap narrower than itself.
 */
const MAX_PUSHES = 16;

export function createPlayer(start: Point): Player {
  return {
    x: start.x,
    y: start.y,
    prevX: start.x,
    prevY: start.y,
    aim: START_AIM,
    dash: createDash(),
    weapon: createWeapon(),
    armour: createArmour(),
  };
}

/** Moves, dashes and aims the player for one step. The world fires the gun (see world.ts). */
export function stepPlayer(
  player: Player,
  input: PlayerInput,
  arena: Arena,
  tuning: PlayerTuning,
): void {
  player.prevX = player.x;
  player.prevY = player.y;

  let { moveX, moveY } = input;
  const length = Math.hypot(moveX, moveY);
  if (length > 1) {
    moveX /= length;
    moveY /= length;
  }

  const { dash } = player;
  if (startDashStep(dash, input.dash, tuning.dash)) {
    // In the direction of movement, or toward the aim when standing still.
    // The direction holds for the whole dash.
    const aim = length > 0 ? Math.atan2(moveY, moveX) : aimFor(player, input);
    dash.dirX = Math.cos(aim);
    dash.dirY = Math.sin(aim);
  }
  // A dash replaces walking. Its last step may be only partly dash, and the
  // rest of that step walks.
  const share = dashShare(dash, tuning.dash);
  const burst = share > 0 ? dashStepDistance(tuning.dash) * share : 0;
  const walk = (tuning.player.moveSpeed / STEPS_PER_SECOND) * (1 - share);
  moveBody(
    player,
    moveX * walk + dash.dirX * burst,
    moveY * walk + dash.dirY * burst,
    tuning.player.bodyRadius,
    arena,
  );

  player.aim = aimFor(player, input);
}

/**
 * Whether bullets pass through the mech in the current step: early in a
 * dash, for a while after a hit, and while it is down.
 */
export function isInvulnerable(player: Player, tuning: PlayerTuning): boolean {
  return (
    isDashInvulnerable(player.dash, tuning.dash) ||
    isArmourInvulnerable(player.armour, tuning.armour)
  );
}

/**
 * The aim the input asks for: toward its aim point, or unchanged if it has
 * none. An aim point at the mech itself has no direction, and one that is not
 * a number must never reach the simulation's state.
 */
function aimFor(player: Player, input: PlayerInput): number {
  if (!input.aimAt) return player.aim;
  const dx = input.aimAt.x - player.x;
  const dy = input.aimAt.y - player.y;
  const aim = Math.atan2(dy, dx);
  return (dx !== 0 || dy !== 0) && !Number.isNaN(aim) ? aim : player.aim;
}

/**
 * Moves a round body by (dx, dy), sliding along walls and cover. Long moves
 * go in short passes, so the body can never jump into or through a block, and
 * it stops short of any gap it does not fit through.
 */
export function moveBody(
  pos: Position,
  dx: number,
  dy: number,
  radius: number,
  arena: Arena,
): void {
  // A pass shorter than the radius cannot carry the centre into a block the
  // body was clear of, so every push sends it back the way it came. Half the
  // radius leaves a margin. MAX_MOVE_PER_PASS, half the thinnest block,
  // covers a body with no radius.
  const perPass = radius > 0 ? Math.min(MAX_MOVE_PER_PASS, radius / 2) : MAX_MOVE_PER_PASS;
  const passes = Math.max(1, Math.ceil(Math.hypot(dx, dy) / perPass));
  let fitted = fits(pos, radius, arena);
  for (let i = 0; i < passes; i++) {
    const fromX = pos.x;
    const fromY = pos.y;
    pos.x += dx / passes;
    pos.y += dy / passes;
    const settled = settle(pos, radius, arena);
    if (fitted && !settled) {
      // There is no room for the body where this pass was taking it, such as
      // between two blocks closer together than its width. It stays put.
      pos.x = fromX;
      pos.y = fromY;
      return;
    }
    fitted = settled;
  }
}

/** Whether the body is on the floor and clear of all cover. */
function fits(pos: Position, radius: number, arena: Arena): boolean {
  return (
    isCircleInRect(pos, radius, arena.floor) &&
    !arena.cover.some((block) => overlaps(pos, radius, block))
  );
}

/**
 * Keeps the body on the floor and pushes it out of cover, deepest block
 * first, until it fits. Deepest first means a flat face made of two touching
 * blocks pushes like one face. This also runs when the body stands still, so
 * a block moved onto it in the debug panel, or a room made smaller, pushes it
 * clear. Returns whether the body fits.
 */
function settle(pos: Position, radius: number, arena: Arena): boolean {
  for (let push = 0; push < MAX_PUSHES; push++) {
    keepCircleInRect(pos, radius, arena.floor);
    let deepest: Rect | null = null;
    let depth = TOUCH_TOLERANCE;
    for (const block of arena.cover) {
      const blockDepth = overlapDepth(pos, radius, block);
      if (blockDepth > depth) {
        deepest = block;
        depth = blockDepth;
      }
    }
    if (!deepest) return true;
    if (depth >= radius) leaveBlock(pos, radius, deepest, arena);
    else pushCircleOutOfRect(pos, radius, deepest);
  }
  keepCircleInRect(pos, radius, arena.floor);
  return fits(pos, radius, arena);
}

/**
 * Moves a body whose centre is inside a block out of the nearest side where it
 * fits. Only a debug-panel edit can put it there, such as a block moved onto
 * it beside a wall. If no side has room, it takes the nearest side on the
 * floor, and failing that the nearest side.
 */
function leaveBlock(pos: Position, radius: number, block: Rect, arena: Arena): void {
  const exits: [Position, Position, Position, Position] = [
    { x: block.x - radius, y: pos.y },
    { x: block.x + block.w + radius, y: pos.y },
    { x: pos.x, y: block.y - radius },
    { x: pos.x, y: block.y + block.h + radius },
  ];
  const away = (exit: Position): number => Math.abs(exit.x - pos.x) + Math.abs(exit.y - pos.y);
  exits.sort((a, b) => away(a) - away(b));
  const exit =
    exits.find((place) => fits(place, radius, arena)) ??
    exits.find((place) => isCircleInRect(place, radius, arena.floor)) ??
    exits[0];
  pos.x = exit.x;
  pos.y = exit.y;
}
