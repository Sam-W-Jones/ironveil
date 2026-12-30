import type { Content } from '../data/content';
import { enemyName } from '../menu/wording';
import type { PastRun } from '../save/record';
import type { Ending } from './schema';

/** What the record says of the last run, for the words of the next launch. */
export interface LaunchFacts {
  readonly ending: Ending;
  /** The sector where the last run ended, as "Upper Yards", or null when it is not known. */
  readonly place: string | null;
  /** What destroyed the mech, as "a Ram" or "the Loom", or null when nothing did or it is not known. */
  readonly enemy: string | null;
  /** The exposure the last mech carried when the run ended. */
  readonly exposure: number;
}

/** How the last recorded run went. `runs` counts every run ever recorded, which `past` keeps only the last few of. */
export function launchFacts(
  past: readonly PastRun[],
  runs: number,
  content: Pick<Content, 'sectors' | 'enemies'>,
): LaunchFacts {
  const last = past[0];
  if (runs === 0 || !last) return { ending: 'first', place: null, enemy: null, exposure: 0 };
  const enemy = content.enemies.get(last.by ?? '');
  return {
    ending: last.won ? 'won' : last.quit ? 'ended' : 'lost',
    place: content.sectors[last.sector - 1]?.name ?? null,
    enemy: enemy ? enemyName(enemy) : null,
    exposure: last.exposure ?? 0,
  };
}
