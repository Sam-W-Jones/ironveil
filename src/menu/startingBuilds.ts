import type { Content } from '../data/content';
import { kindsOf } from '../data/schemas';
import type { StartingBuild } from './newRunScreen';
import { enemyName } from './wording';

/** The bosses in the order a run meets them. A run has three. */
const TURNS = ['first', 'second', 'third'];

/**
 * What opens a closed build. A boss goes by its turn in the run and not by its
 * name, because you may not have met it: the codex keeps its name back too.
 */
function openedBy({ enemies, encounters, sectors }: Content, id: string): string {
  const enemy = enemies.get(id);
  if (!enemy) return 'Locked';
  const turn = [...sectors.values()].findIndex(({ bossEncounterId }) =>
    encounters
      .get(bossEncounterId)
      ?.waves.some(({ enemies }) => enemies.some((entry) => kindsOf(entry).includes(id))),
  );
  const boss = TURNS[turn];
  return boss ? `Beat the ${boss} boss to unlock` : `Destroy ${enemyName(enemy)} to unlock`;
}

/**
 * The builds a run can start with, from builds.json, given how often each
 * enemy has been destroyed. A closed one says what opens it.
 */
export function startingBuilds(
  content: Content,
  destroyed: Readonly<Record<string, number>>,
): StartingBuild[] {
  const made: StartingBuild[] = [];
  for (const { id, start } of content.builds.values()) {
    if (!start) continue;
    const { name, description, opensWith } = start;
    const open = opensWith === null || (destroyed[opensWith] ?? 0) > 0;
    made.push({ id, name, description, closed: open ? null : openedBy(content, opensWith) });
  }
  return made;
}
