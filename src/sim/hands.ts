import type { Point } from '../data/schemas';
import { strikeAims } from './aiming';
import type { MechStats } from './build';
import { isTarget } from './enemy';
import { shoveEnemy } from './enemyShove';
import { guardOnce, meleeHit } from './meleeHit';
import { hurtId } from './pair';
import { clearBullets } from './pulse';
import { GEAR_SLOTS, type GearSlot } from './slots';
import { stepsIn } from './time';
import type { GunSettings } from './weapon';
import type { World } from './world';

/**
 * An arm that is a hand of its own (Phase 12: an arm's `hand`). It hangs in the
 * air near you until the trigger is pulled, then goes to where you point,
 * however far off and whatever is between, and strikes there. A blow comes
 * from above, so no plate stops it, and it knocks the enemy bullets there out
 * of the air, as a blade does. It is a melee arm like the others: see
 * meleeHit.ts for the guard it gives and the stagger.
 */
export interface Hand {
  /** Where it is, and where it was at the start of the last step. */
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  /** Steps since the trigger was pulled for its last blow: 0 in the step it was. Null before the first. */
  age: number | null;
  /** Where it set out from for that. */
  fromX: number;
  fromY: number;
}

export interface HandSettings {
  readonly radius: number;
  readonly damage: number;
  /** From the trigger to the blow. */
  readonly landMs: number;
  readonly shove: number;
}

export const createHand = (): Hand => ({
  ...{ x: 0, y: 0, prevX: 0, prevY: 0 },
  ...{ age: null, fromX: 0, fromY: 0 },
});

/** Where a hand hangs with nothing to do: ahead of you, on its own side. */
function restOf({ player, tuning }: World, slot: GearSlot): Point {
  const { restAhead, restAside } = tuning.strangeHand;
  const side = slot === 'leftArm' ? -1 : slot === 'rightArm' ? 1 : 0;
  const cos = Math.cos(player.aim);
  const sin = Math.sin(player.aim);
  return {
    x: player.x + cos * restAhead - sin * restAside * side,
    y: player.y + sin * restAhead + cos * restAside * side,
  };
}

/** Whether a hand has never been anywhere, as one just fitted. */
export const isPlaceless = ({ age, x, y }: Hand): boolean => age === null && x === 0 && y === 0;

/** Has every hand hang by you again, with its last blow over, as when a door has moved you. */
export function gatherHands(world: World): void {
  for (const slot of GEAR_SLOTS) {
    const hand = world.player.strange.hands[slot];
    if (isPlaceless(hand)) continue;
    const { x, y } = restOf(world, slot);
    Object.assign(hand, createHand(), { x, y, prevX: x, prevY: y });
  }
}

/** Sends a hand off to strike. */
export function startBlow(hand: Hand): void {
  hand.age = 0;
  hand.fromX = hand.x;
  hand.fromY = hand.y;
}

/** The step of a blow in which it lands. */
export const landStep = ({ landMs }: Pick<HandSettings, 'landMs'>): number =>
  Math.max(1, Math.round(stepsIn(landMs)));

/** A hand lands where it is. */
function land(world: World, arm: GunSettings, hand: Hand, stats: MechStats): void {
  const { player, tuning, enemies, enemyBullets, tally } = world;
  if (!arm.hand) return;
  const { radius, damage, shove } = arm.hand;
  const struck = new Set<number>();
  for (const enemy of enemies) {
    if (!isTarget(enemy, tuning.enemies) || struck.has(hurtId(enemy))) continue;
    if (Math.hypot(enemy.x - hand.x, enemy.y - hand.y) >= radius + enemy.def.radius) continue;
    struck.add(hurtId(enemy));
    meleeHit(world, arm, enemy, damage, null, stats, guardOnce(struck.size === 1));
    shoveEnemy(enemy, Math.atan2(enemy.y - player.y, enemy.x - player.x), shove);
  }
  tally.cuts += clearBullets(enemyBullets, hand.x, hand.y, radius);
  tally.strange.blows += 1;
}

/** Has the hand of the arm in one slot land on a place at once, wherever it was, as at the end of a rush. */
export function landAt(
  world: World,
  slot: GearSlot,
  arm: GunSettings,
  at: Point,
  stats: MechStats,
): void {
  if (!arm.hand) return;
  const hand = world.player.strange.hands[slot];
  startBlow(hand);
  hand.age = landStep(arm.hand);
  hand.x = at.x;
  hand.y = at.y;
  land(world, arm, hand, stats);
}

/** Moves every hand, and lands the blows that are due. */
export function stepHands(world: World, stats: MechStats, aimAt: Point | null, up: boolean): void {
  const { player, arena, tuning } = world;
  const { restAhead, restShare, stayMs } = tuning.strangeHand;
  const aims = strikeAims(world, stats, aimAt);
  for (const slot of GEAR_SLOTS) {
    const arm = stats.guns[slot];
    const settings = arm?.hand;
    const hand = player.strange.hands[slot];
    if (!settings) {
      Object.assign(hand, createHand());
      continue;
    }
    const rest = restOf(world, slot);
    // One just fitted is at its place at once.
    if (isPlaceless(hand)) Object.assign(hand, rest);
    hand.prevX = hand.x;
    hand.prevY = hand.y;
    const lands = landStep(settings);
    const { floor } = arena;
    const at = aims[slot] ?? {
      x: player.x + Math.cos(player.aim) * restAhead * 3,
      y: player.y + Math.sin(player.aim) * restAhead * 3,
    };
    if (hand.age !== null && hand.age < lands) {
      hand.age += 1;
      const share = hand.age / lands;
      // Slow to leave and quick to come down, and wherever you point by then is where it lands.
      const way = share * share;
      hand.x =
        hand.fromX + (Math.min(floor.x + floor.w, Math.max(floor.x, at.x)) - hand.fromX) * way;
      hand.y =
        hand.fromY + (Math.min(floor.y + floor.h, Math.max(floor.y, at.y)) - hand.fromY) * way;
      if (hand.age === lands && up) land(world, arm, hand, stats);
      continue;
    }
    if (hand.age !== null) hand.age += 1;
    if (hand.age !== null && hand.age < lands + stepsIn(stayMs)) continue;
    hand.x += (rest.x - hand.x) * restShare;
    hand.y += (rest.y - hand.y) * restShare;
  }
}
