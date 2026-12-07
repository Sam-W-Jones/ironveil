import { tuning } from '../../src/config/tuning';
import { loadBuiltInContent } from '../../src/data/content';
import { createWorld, type World } from '../../src/sim/world';

/**
 * A world with its own copies of the shipped tuning and content, so a test
 * can edit either. `enemies` is how many enemies the room keeps alive: 0
 * gives a quiet room, for tests that enemies would disturb.
 */
export function makeWorld(seed: number, enemies = tuning.enemies.count): World {
  const own = structuredClone(tuning);
  own.enemies.count = enemies;
  return createWorld({ seed, tuning: own, content: loadBuiltInContent() });
}
