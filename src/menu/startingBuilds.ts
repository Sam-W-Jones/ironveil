import type { Content } from '../data/content';
import type { StartingBuild } from './newRunScreen';

/**
 * The builds a run can start with, from builds.json, given how often each
 * enemy has been destroyed. What opens one is told by its sector, since the
 * codex keeps back the names of enemies you have not met.
 */
export function startingBuilds(
  { builds, enemies, sectors, encounters }: Content,
  destroyed: Readonly<Record<string, number>>,
): StartingBuild[] {
  const holds = (encounterId: string, enemyId: string): boolean =>
    encounters
      .get(encounterId)
      ?.waves.some((wave) => wave.enemies.some((it) => it.enemyId === enemyId)) ?? false;
  const made: StartingBuild[] = [];
  for (const { id, start } of builds.values()) {
    if (!start) continue;
    const { name, description, opensWith } = start;
    const open = opensWith === null || (destroyed[opensWith] ?? 0) > 0;
    const place = sectors.find(({ bossEncounterId }) => holds(bossEncounterId, opensWith ?? ''));
    const boss = place
      ? `what holds the ${place.name}`
      : (enemies.get(opensWith ?? '')?.name ?? '');
    made.push({ id, name, description, closed: open ? null : `Opens once you destroy ${boss}` });
  }
  return made;
}
