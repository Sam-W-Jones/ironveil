import { isDown } from '../sim/armour';
import { STEPS_PER_SECOND } from '../sim/time';
import type { World } from '../sim/world';

/** What the end of a run shows. */
export interface SummaryModel {
  readonly won: boolean;
  readonly heading: string;
  /** Where it ended. */
  readonly place: string;
  readonly rows: readonly (readonly [label: string, value: string])[];
}

/** A length of play as minutes and seconds. */
export function clockText(steps: number): string {
  const seconds = Math.floor(steps / STEPS_PER_SECOND);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/**
 * Null while the run goes on, and in the sandbox. A run with its enemy
 * bullets slowed for any of it says so, since its time is not to be held against others.
 */
export function summaryModel(world: World): SummaryModel | null {
  const { run, content, player } = world;
  if (!run?.ended) return null;
  const { stats } = run;
  const sector = content.sectors[run.sector];
  return {
    won: run.ended === 'won',
    // You can also end a run yourself, from the pause menu.
    heading:
      run.ended === 'won' ? 'RUN COMPLETE' : isDown(player.armour) ? 'MECH LOST' : 'RUN ENDED',
    place: `Sector ${run.sector + 1} of ${content.sectors.length}, ${sector?.name ?? ''}`,
    rows: [
      ['Time', clockText(stats.steps)],
      ['Rooms cleared', String(stats.roomsCleared)],
      ['Enemies destroyed', String(stats.kills)],
      ['Parts fitted', String(stats.partsFitted)],
      ['Damage taken', String(stats.damageTaken)],
      ...(stats.slowest < 1
        ? [['Speed of enemy bullets', `${Math.round(stats.slowest * 100)}%`] as const]
        : []),
      ['Seed', String(run.seed)],
    ],
  };
}
