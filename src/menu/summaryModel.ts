import { isDown } from '../sim/armour';
import type { HitCause } from '../sim/runState';
import { STEPS_PER_SECOND } from '../sim/time';
import type { World } from '../sim/world';
import { enemyName } from './wording';

/** What the end of a run shows. */
export interface SummaryModel {
  readonly won: boolean;
  readonly heading: string;
  /** Where it ended. */
  readonly place: string;
  readonly rows: readonly (readonly [label: string, value: string])[];
  /** What a win opened, as a line, or null when it opened nothing. */
  readonly opens: string | null;
}

/** A length of play as minutes and seconds. */
export function clockText(steps: number): string {
  const seconds = Math.floor(steps / STEPS_PER_SECOND);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/**
 * What the last hit was, as a phrase: "a Ram, by touch", "a Mortar's shell",
 * "the heat of your own core". Null where it is not known, or names an enemy the
 * content does not have.
 */
export function causeText(cause: HitCause | null, { content }: World): string | null {
  if (!cause) return null;
  if (cause.kind === 'heat') return 'the heat of your own core';
  const enemy = content.enemies.get(cause.enemyId ?? '');
  if (!enemy) return null;
  const who = enemyName(enemy);
  if (cause.kind === 'body') return `${who}, by touch`;
  return `${who}'s ${cause.kind === 'shell' ? 'shell' : 'bullet'}`;
}

/**
 * Null while the run goes on, and in the sandbox. A run with its enemy
 * bullets slowed for any of it says so, since its time is not to be held against others.
 */
export function summaryModel(world: World, opened: number | null = null): SummaryModel | null {
  const { run, content, player } = world;
  if (!run?.ended) return null;
  const { stats } = run;
  const sector = content.sectors[run.sector];
  // Only a mech that was put down was destroyed by something: you can end a run yourself.
  const cause =
    run.ended === 'lost' && isDown(player.armour) ? causeText(stats.lastHit, world) : null;
  const build = content.builds.get(run.buildId ?? '')?.start?.name;
  return {
    won: run.ended === 'won',
    // You can also end a run yourself, from the pause menu.
    heading:
      run.ended === 'won' ? 'RUN COMPLETE' : isDown(player.armour) ? 'MECH LOST' : 'RUN ENDED',
    place: `Sector ${run.sector + 1} of ${content.sectors.length}, ${sector?.name ?? ''}`,
    rows: [
      ...(cause === null ? [] : [['Destroyed by', cause] as const]),
      ...(run.level > 0 ? [['Threat level', String(run.level)] as const] : []),
      ['Time', clockText(stats.steps)],
      ['Rooms cleared', String(stats.roomsCleared)],
      ['Enemies destroyed', String(stats.kills)],
      ['Parts fitted', String(stats.partsFitted)],
      ['Upgrades made', String(stats.upgrades)],
      // Damage, whatever it took: once the pips are gone a hit costs a part, not a pip.
      ['Damage taken', String(stats.damageTaken)],
      ['Near misses', String(stats.grazes)],
      ...(stats.slowest < 1
        ? [['Speed of enemy bullets', `${Math.round(stats.slowest * 100)}%`] as const]
        : []),
      ['Seed', String(run.seed)],
    ],
    opens:
      run.ended === 'won' && opened !== null && build
        ? `Threat level ${opened} is now open with the ${build} build.`
        : null,
  };
}
