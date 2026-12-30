import type { MechStats } from './build';
import { attacksOf, healthOf, isTarget, type Enemy } from './enemy';
import { flare } from './gear';
import { nextPattern } from './scanner';
import { stepsIn } from './time';
import { dropAttack } from './windups';
import { headAs } from './worn';
import type { World } from './world';

/**
 * The scanner's two upgrades, both of an enemy whose next shot shows. Weak
 * spot: it takes more damage. Jammer: enough damage, and the shot never comes.
 */

/** Whether the scanner shows an enemy's next shot now. */
export function isShown(world: World, enemy: Enemy, stats: MechStats): boolean {
  const { scanner } = stats;
  if (!scanner || !isTarget(enemy, world.tuning.enemies)) return false;
  const next = nextPattern(enemy, world.content, world.tuning.enemies);
  return next !== null && next.steps <= stepsIn(scanner.warnMs);
}

/** Opens the weak spots of this step, and jams whoever has been hurt enough. It runs before your bullets hit. */
export function openWeakSpots(world: World, stats: MechStats): void {
  const { weakSpot, jams } = headAs(stats, 'scanner') ?? {};
  for (const enemy of world.enemies) {
    enemy.weakness = 1;
    if (weakSpot === undefined && !jams) {
      enemy.shownAt = null;
      continue;
    }
    if (!isShown(world, enemy, stats)) {
      enemy.shownAt = null;
      continue;
    }
    enemy.shownAt ??= enemy.harm;
    if (weakSpot !== undefined) enemy.weakness = weakSpot;
    if (!jams) continue;
    const share = enemy.def.rank === 'boss' ? jams.bossShare : jams.share;
    if (enemy.harm - enemy.shownAt < healthOf(enemy) * share) continue;
    jam(enemy);
    flare(world, 'jam', enemy, enemy.def.radius);
  }
}

/** Takes away the shot an enemy was about to fire: it goes on to rest, and then to its next. */
function jam(enemy: Enemy): void {
  if (!enemy.attack) {
    enemy.last = enemy.next;
    enemy.next = (enemy.next + 1) % attacksOf(enemy).length;
  }
  dropAttack(enemy);
  enemy.shownAt = null;
}
