import type { Content } from '../data/content';
import { kindsOf } from '../data/schemas';
import type { StartingBuild } from './newRunScreen';

/** The bosses in the order a run meets them. A run has three. */
const TURNS = ['first', 'second', 'third'];

/** The ids of the bosses a sector may end with. Either opens what waits for it. */
function bossesOf({ enemies, encounters, sectors }: Content, sectorId: string): string[] {
  const sector = sectors.find(({ id }) => id === sectorId);
  const waves = (sector?.bosses ?? []).flatMap(
    ({ encounterId }) => encounters.get(encounterId)?.waves ?? [],
  );
  const ids = waves.flatMap((wave) => wave.enemies.flatMap(kindsOf));
  return ids.filter((id) => enemies.get(id)?.rank === 'boss');
}

/**
 * The builds a run can start with, from builds.json, given how often each
 * enemy has been destroyed. A closed one says what opens it: a boss by its
 * turn in the run and not by its name, because you may not have met it, and
 * the codex keeps its name back too.
 */
export function startingBuilds(
  content: Content,
  destroyed: Readonly<Record<string, number>>,
): StartingBuild[] {
  const made: StartingBuild[] = [];
  for (const { id, start } of content.builds.values()) {
    if (!start) continue;
    const { name, description, opensAfter } = start;
    const open =
      opensAfter === null ||
      bossesOf(content, opensAfter).some((boss) => (destroyed[boss] ?? 0) > 0);
    const turn = TURNS[content.sectors.findIndex((sector) => sector.id === opensAfter)];
    made.push({ id, name, description, closed: open ? null : `Beat the ${turn} boss to unlock` });
  }
  return made;
}
