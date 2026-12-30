import type { Content } from '../data/content';
import type { StartingBuild } from './newRunScreen';
import { enemyName } from './wording';

/**
 * The builds a run can start with, from builds.json, given how often each
 * enemy has been destroyed. A closed one names what opens it: the enemy,
 * from the data, which is a boss for those that start closed.
 */
export function startingBuilds(
  { builds, enemies }: Content,
  destroyed: Readonly<Record<string, number>>,
): StartingBuild[] {
  const made: StartingBuild[] = [];
  for (const { id, start } of builds.values()) {
    if (!start) continue;
    const { name, description, opensWith } = start;
    const open = opensWith === null || (destroyed[opensWith] ?? 0) > 0;
    const enemy = enemies.get(opensWith ?? '');
    // A boss is beaten, and anything else destroyed.
    const how = enemy?.rank === 'boss' ? 'Beat' : 'Destroy';
    const closed = enemy ? `${how} ${enemyName(enemy)} to unlock` : 'Locked';
    made.push({ id, name, description, closed: open ? null : closed });
  }
  return made;
}
