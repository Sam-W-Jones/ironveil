import type { Ball } from './ball';
import { flare } from './gear';
import { addShove } from './shove';
import { STEPS_PER_SECOND, stepsIn } from './time';
import type { World } from './world';

/**
 * Speed that goes into a swung weight, and out of it again (Phase 12: what a
 * coupling sets as `carries`). However the mech is moved, by its legs, a dash or
 * a hook, the weight has it, and loses it slowly. It then swings faster and
 * strikes harder, and letting it go throws the mech after it.
 */
export interface CarrySettings {
  readonly fullSpeed: number;
  readonly harder: number;
  readonly quicker: number;
  readonly fadeMs: number;
  readonly lunge: number;
}

/** Takes in how fast the mech has moved in this step. */
export function gatherSpeed({ player }: World, ball: Ball, settings?: CarrySettings): void {
  if (!settings) {
    ball.carried = 0;
    return;
  }
  const speed = Math.hypot(player.x - player.prevX, player.y - player.prevY) * STEPS_PER_SECOND;
  const kept = ball.carried - 1 / Math.max(1, stepsIn(settings.fadeMs));
  ball.carried = Math.max(0, kept, Math.min(1, speed / settings.fullSpeed));
}

/** How many times as hard, or as fast, a weight with a share of the full speed in it is. */
export const withSpeed = (times: number | undefined, share: number): number =>
  1 + ((times ?? 1) - 1) * share;

/** The weight is let go at `angle`, with a share of its full force, and takes the mech along. */
export function lunge(
  world: World,
  ball: Ball,
  settings: CarrySettings | undefined,
  angle: number,
  share: number,
): void {
  const px = (settings?.lunge ?? 0) * share;
  if (px <= 0) return;
  const { player } = world;
  addShove(player.kick, angle, px);
  flare(world, 'heave', player, 60 + 90 * ball.carried, angle);
}
