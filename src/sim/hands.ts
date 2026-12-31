import type { Point } from '../data/schemas';
import type { MechStats } from './build';
import { hitScale } from './drift';
import { hurtNear } from './enemyHits';
import { clearBullets } from './pulse';
import { isTarget } from './enemy';
import { shoveEnemy } from './enemyShove';
import { GEAR_SLOTS } from './slots';
import { stepsIn } from './time';
import type { World } from './world';

/**
 * An arm that is a hand of its own (Phase 12: an arm's `hand`). It hangs in the
 * air near you until the trigger is pulled, then goes to where you point,
 * however far off and whatever is between, and strikes there. A blow comes
 * from above, so no plate stops it, and it knocks the enemy bullets there out
 * of the air, as a blade does.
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

/** Sends a hand off to strike. */
export function startBlow(hand: Hand): void {
  hand.age = 0;
  hand.fromX = hand.x;
  hand.fromY = hand.y;
}

/** The step of a blow in which it lands. */
export const landStep = ({ landMs }: Pick<HandSettings, 'landMs'>): number =>
  Math.max(1, Math.round(stepsIn(landMs)));

/** Moves every hand, and lands the blows that are due. Returns how many enemies they hurt. */
export function stepHands(
  world: World,
  stats: MechStats,
  aimAt: Point | null,
  up: boolean,
): number {
  const { player, arena, tuning, enemies, enemyBullets, tally } = world;
  const { restAhead, restAside, restShare, stayMs } = tuning.strangeHand;
  let hits = 0;
  for (const slot of GEAR_SLOTS) {
    const settings = stats.guns[slot]?.hand;
    const hand = player.strange.hands[slot];
    if (!settings) {
      Object.assign(hand, createHand());
      continue;
    }
    // Where it hangs with nothing to do: ahead of you, on its own side.
    const side = slot === 'leftArm' ? -1 : slot === 'rightArm' ? 1 : 0;
    const cos = Math.cos(player.aim);
    const sin = Math.sin(player.aim);
    const restX = player.x + cos * restAhead - sin * restAside * side;
    const restY = player.y + sin * restAhead + cos * restAside * side;
    // One just fitted, or that a door has left behind, is at its place at once.
    if (hand.age === null && hand.x === 0 && hand.y === 0)
      Object.assign(hand, { x: restX, y: restY });
    hand.prevX = hand.x;
    hand.prevY = hand.y;
    const lands = landStep(settings);
    const { floor } = arena;
    const at = aimAt ?? { x: player.x + cos * restAhead * 3, y: player.y + sin * restAhead * 3 };
    if (hand.age !== null && hand.age < lands) {
      hand.age += 1;
      const share = hand.age / lands;
      // Slow to leave and quick to come down, and wherever you point by then is where it lands.
      const way = share * share;
      hand.x =
        hand.fromX + (Math.min(floor.x + floor.w, Math.max(floor.x, at.x)) - hand.fromX) * way;
      hand.y =
        hand.fromY + (Math.min(floor.y + floor.h, Math.max(floor.y, at.y)) - hand.fromY) * way;
      if (hand.age < lands || !up) continue;
      const { radius, damage, shove } = settings;
      const near = enemies.filter((enemy) => isTarget(enemy, tuning.enemies));
      for (const enemy of near) {
        if (Math.hypot(enemy.x - hand.x, enemy.y - hand.y) >= radius + enemy.def.radius) continue;
        shoveEnemy(enemy, Math.atan2(enemy.y - player.y, enemy.x - player.x), shove);
      }
      hits += hurtNear(near, hand.x, hand.y, radius, damage * hitScale(player, stats));
      tally.cuts += clearBullets(enemyBullets, hand.x, hand.y, radius);
      tally.strange.blows += 1;
      continue;
    }
    if (hand.age !== null) hand.age += 1;
    if (hand.age !== null && hand.age < lands + stepsIn(stayMs)) continue;
    hand.x += (restX - hand.x) * restShare;
    hand.y += (restY - hand.y) * restShare;
  }
  return hits;
}
