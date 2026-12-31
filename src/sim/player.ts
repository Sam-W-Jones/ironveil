import type { Point } from '../data/schemas';
import type { Arena } from './arena';
import { createArmour, isArmourInvulnerable, type Armour, type ArmourSettings } from './armour';
import { createBacks, isBackGrace, type Back } from './backs';
import { moveBody, slipBody, slipReach } from './body';
import type { Build, SlotName } from './build';
import {
  createDash,
  dashShare,
  dashStepDistance,
  isDashInvulnerable,
  startDashStep,
  type Dash,
  type DashSettings,
} from './dash';
import { springOff } from './dashSpring';
import { dashDrift, steerDrift, type DriftSettings } from './drift';
import { isExchangeGrace } from './exchange';
import { foldDash } from './fold';
import { createFrame, type Frame } from './frameState';
import { createGear, type Gear } from './gear';
import { steerVelocity, stopAgainstBlocks, type GlideSettings } from './glide';
import { createGuard, isGuardGrace, type Guard, type GuardSettings } from './guard';
import { isHauledSafe, type Haul } from './haul';
import type { BackStats } from './partStats';
import { isSpared } from './relief';
import { isUntouched } from './untouched';
import { createShove, type Shove } from './shove';
import { isSkating, skateSpeed } from './skate';
import { createSidePace, type SidePace } from './sidePace';
import { createStrange, type Strange } from './strange';
import type { PerSlot } from './slots';
import { STEPS_PER_SECOND } from './time';
import { createWeapon, type GunSettings, type Weapon } from './weapon';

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
  /** The walking velocity in pixels per second, without the dash: see glide.ts. */
  vx: number;
  vy: number;
  readonly dash: Dash;
  /** What is left of its arms' kicks: see kick.ts. */
  readonly kick: Shove;
  /** What is carrying it along now, as a hook's line or a rush does: see haul.ts. */
  haul: Haul | null;
  readonly weapon: Weapon;
  /** What the back part in each slot that may hold one is doing: see backs.ts. */
  readonly backs: PerSlot<Back>;
  /** How fast the enemies' side of the room goes, which some cores set: see sidePace.ts. */
  readonly side: SidePace;
  /** What the strange parts keep: see strange.ts. */
  readonly strange: Strange;
  readonly armour: Armour;
  /** The armour its melee arms give, over its own: see guard.ts. */
  readonly guard: Guard;
  /** What the core and legs keep count of: see frameState.ts. */
  readonly frame: Frame;
  /** The parts fitted now. The debug panel can change them. */
  readonly build: Build;
  /** What its heads, back parts and couplings remember: see gear.ts. */
  readonly gear: Gear;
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
  /** Whether the dash button is held, for a dash that skates: see skate.ts. Left out, it is not. */
  readonly dashHeld?: boolean;
  /** Whether the trigger is held, or was pressed since the last step. */
  readonly fire: boolean;
  /** Whether the back part's ability (Q) was pressed since the last step. */
  readonly ability: boolean;
  /** Whether E was pressed since the last step: it opens the refit bay on a part you stand on, and closes it. */
  readonly interact: boolean;
  /** The slot picked in the refit bay (keys 1 to 6, or a click) since the last step, or null for none. */
  readonly pickSlot: SlotName | null;
  /** One slot down the bay's list, 1, or up it, -1, or 0 for neither. */
  readonly slotStep: number;
  /** The next part for the picked slot, 1, or the last one, -1, or 0 for neither. */
  readonly browse: number;
  /** Whether the bay was asked to equip the part it shows (Enter) since the last step. */
  readonly confirm: boolean;
  /** Whether the bay was asked to take out the part fitted in the picked slot since the last step. */
  readonly remove: boolean;
  /** Whether the bay was asked to strip the part it shows for scrap since the last step: see works.ts. */
  readonly strip: boolean;
  /** Which of the part's upgrades the bay was asked to make, from 0, or null for none. */
  readonly upgrade: number | null;
  /** Whether the bay was asked to close (Esc) since the last step. */
  readonly leave: boolean;
}

export const NO_INPUT: PlayerInput = {
  moveX: 0,
  moveY: 0,
  aimAt: null,
  dash: false,
  fire: false,
  ability: false,
  interact: false,
  pickSlot: null,
  slotStep: 0,
  browse: 0,
  confirm: false,
  remove: false,
  strip: false,
  upgrade: null,
  leave: false,
};

/** The numbers the player's movement, dash and armour read: see build.ts. */
export interface PlayerSettings {
  readonly player: {
    /** Walking speed, in pixels per second. */
    readonly moveSpeed: number;
    /** How gliding legs speed up and slow down. Null for legs that start and stop at once. */
    readonly glide: GlideSettings | null;
    /** How legs that nothing slows gather speed, or null for any other: see drift.ts. */
    readonly drift?: DriftSettings | null;
    /** The size of the mech's body against walls and cover. */
    readonly bodyRadius: number;
    /** The cockpit, the only part of the mech that bullets can hit. */
    readonly hitboxRadius: number;
  };
  readonly dash: DashSettings;
  readonly armour: ArmourSettings;
  /** The arms: any that leave you untouchable. Left out where there are none to ask about. */
  readonly guns?: PerSlot<Pick<GunSettings, 'untouchedMs'> | null>;
  /** The back parts' aegis, rush and changing of places. Left out where there is none to ask about. */
  readonly backs?: PerSlot<Pick<BackStats, 'aegis' | 'rush' | 'exchange'>>;
  /** The guard. Left out in the same way. */
  readonly guard?: GuardSettings;
}

/** Aims up the screen until the pointer first moves. */
const START_AIM = -Math.PI / 2;

/** A fresh mech at `start`, with its own copy of `build`. */
export function createPlayer(start: Point, build: Build): Player {
  return {
    x: start.x,
    y: start.y,
    prevX: start.x,
    prevY: start.y,
    aim: START_AIM,
    vx: 0,
    vy: 0,
    dash: createDash(),
    kick: createShove(),
    haul: null,
    weapon: createWeapon(),
    backs: createBacks(),
    side: createSidePace(),
    strange: createStrange(),
    armour: createArmour(),
    guard: createGuard(),
    frame: createFrame(),
    build: { ...build },
    gear: createGear(),
  };
}

/**
 * Moves, dashes and aims the player for one step. The world fires the gun
 * (see world.ts). `pace` is the share of its speed it walks at, as while it
 * holds a shield up. A dash is as fast as ever.
 */
export function stepPlayer(
  player: Player,
  input: PlayerInput,
  arena: Arena,
  settings: PlayerSettings,
  pace = 1,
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
  const { drift } = settings.player;
  if (startDashStep(dash, input.dash, settings.dash)) {
    // In the direction of movement, or toward the aim when standing still.
    // The direction holds for the whole dash.
    // A jump goes where you aim, however you move.
    const { slips, aimed, folds } = settings.dash;
    const aim = length > 0 && !aimed ? Math.atan2(moveY, moveX) : aimFor(player, input);
    dash.dirX = Math.cos(aim);
    dash.dirY = Math.sin(aim);
    const way = { x: dash.dirX, y: dash.dirY };
    const distance = aimed
      ? jumpOf(player, input, settings.dash, aimed.least)
      : settings.dash.distance;
    dash.reach = slips ? slipReach(player, way, distance, settings.player.bodyRadius, arena) : null;
    if (folds) foldDash(player, dash);
    if (drift) dashDrift(player, dash, drift);
  }
  dash.skating = isSkating(player, input.dashHeld === true, settings.dash);
  // Skating steers with the keys, where a dash goes as it began.
  if (dash.skating && length > 0) {
    dash.dirX = moveX / length;
    dash.dirY = moveY / length;
  }
  // A dash replaces walking. Its last step may be only partly dash, and the
  // rest of that step walks. Gliding legs come out of a dash at walking
  // speed in its direction, and glide on from there.
  const share = dash.skating ? 1 : dashShare(dash, settings.dash);
  const burst =
    share > 0 ? dashStepDistance(dash, settings.dash) * share * skateSpeed(dash, settings.dash) : 0;
  const legs = settings.player;
  if (share > 0 && legs.glide) {
    player.vx = dash.dirX * legs.moveSpeed;
    player.vy = dash.dirY * legs.moveSpeed;
  } else if (drift) {
    if (share === 0) steerDrift(player, moveX, moveY, legs.moveSpeed, drift);
  } else {
    steerVelocity(player, moveX, moveY, legs.moveSpeed * pace, legs.glide);
  }
  const walk = (1 - share) / STEPS_PER_SECOND;
  let dx = player.vx * walk;
  let dy = player.vy * walk;
  const slips = share > 0 && dash.reach !== null;
  const { springs } = settings.dash;
  if (slips) {
    slipBody(player, dash.dirX * burst, dash.dirY * burst, legs.bodyRadius, arena);
  } else {
    dx += dash.dirX * burst;
    dy += dash.dirY * burst;
  }
  // Part way through cover it must not be pushed out: only the end of the dash is clear.
  if (!slips || share < 1) moveBody(player, dx, dy, legs.bodyRadius, arena);
  if (springs !== undefined && share === 1 && !slips) {
    springOff(dash, springs, dx, dy, player.x - player.prevX, player.y - player.prevY);
  }
  if ((legs.glide || drift) && share === 0) {
    const movedX = player.x - player.prevX;
    const movedY = player.y - player.prevY;
    stopAgainstBlocks(player, dx, dy, movedX, movedY, STEPS_PER_SECOND);
  }

  player.aim = aimFor(player, input);
}

/** How far a dash that goes where you aim goes: to the aim point, between its least and its distance. */
function jumpOf(player: Player, input: PlayerInput, { distance }: DashSettings, least: number) {
  if (!input.aimAt) return distance;
  const far = Math.hypot(input.aimAt.x - player.x, input.aimAt.y - player.y);
  return Math.min(distance, Math.max(least, far));
}

/**
 * Whether bullets pass through the mech in the current step: early in a
 * dash, for a while after a hit or after something else took one for you, on a
 * rush and just after it, and while it is down.
 */
export function isInvulnerable(player: Player, settings: PlayerSettings): boolean {
  return (
    isDashInvulnerable(player.dash, settings.dash) ||
    isArmourInvulnerable(player.armour, settings.armour) ||
    isHauledSafe(player.haul) ||
    isGuardGrace(player.guard, settings.guard) ||
    isSpared(player) ||
    (settings.backs !== undefined &&
      (isBackGrace(player.backs, settings.backs) ||
        isExchangeGrace(player.strange.exchanges, settings.backs))) ||
    (settings.guns !== undefined && isUntouched(player.weapon, settings.guns))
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
