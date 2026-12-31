import type { Enemy } from './enemy';
import { harm } from './enemyHits';
import { push } from './enemyMoves';
import { bulletMeets } from './hits';
import { isPhantom, removeBullet } from './bullets';
import { STEPS_PER_SECOND } from './time';
import type { World } from './world';

/**
 * An enemy held in front of the mech (plan, Phase 12: the Grapple's Tether).
 * It goes where you turn, by the same rules as anything that moves, and the
 * enemy bullets that meet it go no farther. Each hurts it a little.
 */

/** Left behind by more than this, it is no longer held, in pixels. */
const LOST = 60;

/** Holds an enemy `far` from the mech's centre along its aim, and stops bullets with it. Returns false once it has slipped away. */
export function stopWith(world: World, enemy: Enemy, far: number): boolean {
  const { player, arena, enemyBullets: bullets, tally, tuning } = world;
  const { tetherSwing, tetherHurt } = tuning.melee;
  const dx = player.x + Math.cos(player.aim) * far - enemy.x;
  const dy = player.y + Math.sin(player.aim) * far - enemy.y;
  const distance = Math.hypot(dx, dy);
  if (distance > 0) {
    const share = Math.min(1, tetherSwing / STEPS_PER_SECOND / distance);
    push(enemy, dx * share, dy * share, arena);
  }
  // From the end, so the bullet a removal moves into slot i has been checked.
  for (let i = bullets.count - 1; i >= 0; i--) {
    if (isPhantom(bullets, i) || !bulletMeets(bullets, i, enemy, enemy.def.radius)) continue;
    harm(enemy, tetherHurt * bullets.damage[i], false, world.enemies);
    removeBullet(bullets, i);
    tally.blocks += 1;
  }
  const { x, y } = player;
  return Math.hypot(enemy.x - x, enemy.y - y) < far + LOST;
}
