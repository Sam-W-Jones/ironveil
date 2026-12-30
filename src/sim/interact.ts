import { isDown } from './armour';
import { mayRefit, partToOpenOn } from './refit';
import { benchDistance } from './salvageBay';
import { canUpgrade } from './works';
import type { World } from './world';

/**
 * What E does now: `repair` at the salvage bay's bench, `ride` the lift, or
 * open the bay to `refit`. Null when it would do nothing. The HUD can show
 * it, and the simulation asks the same question when E is pressed.
 */
export type Action = 'repair' | 'ride' | 'refit';

/**
 * The bench and the lift must be near. In a run a part need not be, nor need
 * there be one, so they win over any part that is out of the salvage's reach,
 * and over one within it when they are no farther away.
 */
export function actionFor(world: World): Action | null {
  const { run, player, tuning } = world;
  if (isDown(player.armour) || world.refit || run?.transition || run?.ended) return null;
  const part = partToOpenOn(world);
  if (run) {
    const toPart = part ? Math.hypot(part.x - player.x, part.y - player.y) : Infinity;
    const near = toPart <= tuning.salvage.reach ? toPart : Infinity;
    const toBench = benchDistance(world, run);
    if (toBench <= tuning.run.benchReach && toBench <= near) return 'repair';
    const { lift } = run;
    const toLift = lift ? Math.hypot(lift.x - player.x, lift.y - player.y) : Infinity;
    if (toLift <= tuning.run.liftRadius && toLift <= near) return 'ride';
  }
  return mayRefit(world) ? 'refit' : null;
}

/**
 * Whether there is something to open the bay for: a part to look at, or an
 * upgrade you could make. In a quiet room it opens without, but the prompt
 * would then only be in the way.
 */
export const worthRefit = (world: World): boolean =>
  partToOpenOn(world) !== null || canUpgrade(world);
