import type { EncounterDef } from '../data/schemas';
import { canBeElite } from './elites';
import { STREAM, streamRng } from './rng';
import { currentRoom, type Run } from './runState';
import { drawFight, type LateElite } from './waves';
import type { World } from './world';

/**
 * The current room's fight, or null without one. It is drawn from a generator
 * of its own, so a run left mid-fight finds the same one again.
 */
export function fightOf({ content, threat }: World, run: Run): EncounterDef | null {
  const { encounterId, id, prize, kind } = currentRoom(run);
  const encounter = content.encounters.get(encounterId ?? '');
  if (!encounter) return null;
  // No sector has a hundred rooms, so no two rooms of a run share a number.
  const rng = streamRng(run.seed, STREAM.fights, run.sector * 100 + id);
  // Its own generator again, so that choosing the elite moves no other draw.
  const late: LateElite | undefined =
    threat.lateElite && kind === 'fight'
      ? {
          rng: streamRng(run.seed, STREAM.crowns, run.sector * 100 + id),
          canBe: (enemyId) => canBeElite(content, enemyId),
        }
      : undefined;
  return drawFight(encounter, rng, prize === 'cache', late);
}
