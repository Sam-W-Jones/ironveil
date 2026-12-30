import type { Content } from '../data/content';
import { kindsOf } from '../data/schemas';
import { openLevel } from '../sim/threat';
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
  /** The highest threat level won with each build, and the level chosen last. */
  record: {
    readonly won: Readonly<Record<string, number>>;
    readonly chose: Readonly<Record<string, number>>;
  } = { won: {}, chose: {} },
): StartingBuild[] {
  const made: StartingBuild[] = [];
  for (const { id, start } of content.builds.values()) {
    if (!start) continue;
    const { name, description, opensAfter } = start;
    const open =
      opensAfter === null ||
      bossesOf(content, opensAfter).some((boss) => (destroyed[boss] ?? 0) > 0);
    const turn = TURNS[content.sectors.findIndex((sector) => sector.id === opensAfter)];
    const levels = openLevel(record.won[id], content.threats.length);
    const closed = open ? null : `Beat the ${turn} boss to unlock`;
    made.push({
      id,
      name,
      description,
      closed,
      open: levels,
      level: Math.min(record.chose[id] ?? 0, levels),
    });
  }
  return made;
}

/** The highest threat level won with each build that has won, by its name, in the order of the builds. */
export function levelsWon(
  content: Content,
  won: Readonly<Record<string, number>>,
): { readonly name: string; readonly level: number }[] {
  return [...content.builds.values()].flatMap(({ id, start }) => {
    const level = won[id];
    return start && level !== undefined
      ? [{ name: start.name, level: Math.min(level, content.threats.length) }]
      : [];
  });
}
