import * as z from 'zod';
import type { RunSnapshot } from '../sim/snapshot';

/**
 * What the game remembers between visits (plan, Phase 5), as one record of
 * plain data. Every part of it has a fallback, so a record from an older
 * version, or with a piece missing, keeps all that still makes sense.
 */

/**
 * The shape of a saved run. Add one whenever World, Run, Player or Tally gain
 * or lose a field: tests/unit/save.test.ts fails until you do. Only a change that
 * olderRuns.ts puts right in the runs saved before it may leave this as it is.
 */
export const RUN_VERSION = 12;

const count = z.number().int().nonnegative();

/** How often you have met each thing, by its id. */
const CountsSchema = z.record(z.string(), count);

const PastRunSchema = z.object({
  seed: count,
  won: z.boolean(),
  /** How far it got, counted from 1. */
  sector: count,
  /** How long it took, in steps. */
  steps: count,
  kills: count,
  /** The threat level it was played at. */
  level: count.catch(0).default(0),
  /** The build it began with, by its id in builds.json, or null for another. */
  buildId: z.string().nullable().catch(null).default(null),
  /** What destroyed the mech, by its id in enemies.json: left out for a run that ended some other way, and in older records. */
  by: z.string().optional().catch(undefined),
  /** Whether the run was ended from the menu, rather than lost or won. */
  quit: z.boolean().optional().catch(undefined),
  /** The exposure the mech carried when the run ended. */
  exposure: count.optional().catch(undefined),
});
export type PastRun = Readonly<z.infer<typeof PastRunSchema>>;

/** What the menus say of a run in progress before it is taken up again. */
const GlanceSchema = z.looseObject({
  run: z.looseObject({
    seed: count,
    sector: count,
    stats: z.looseObject({ steps: count, kills: count }),
  }),
});

/**
 * A run in progress. Only its wrapping is checked here, and what the menus
 * read of it: the rest is the simulation's own state, which `version` and
 * `content` vouch for.
 */
const SavedRunSchema = z.object({
  version: z.literal(RUN_VERSION),
  /** Drawn each time a run is begun or taken up, so a tab can tell whether the saved one is still its own. */
  id: count,
  /** The fingerprint of the content it was played with. */
  content: z.string(),
  state: z.custom<RunSnapshot>((value) => GlanceSchema.safeParse(value).success),
});
export type SavedRun = Readonly<z.infer<typeof SavedRunSchema>>;

export const SaveSchema = z.object({
  /** Parts you have fitted, and how many times. */
  parts: CountsSchema.catch({}).default({}),
  /** Enemies you have destroyed, and how many. */
  enemies: CountsSchema.catch({}).default({}),
  /** Couplings you have found, and in how many runs you made each. */
  couplings: CountsSchema.catch({}).default({}),
  /** Newest first. */
  past: z.array(PastRunSchema).catch([]).default([]),
  runs: count.catch(0).default(0),
  wins: count.catch(0).default(0),
  /** The fastest win, in steps, or null before the first. */
  best: count.nullable().catch(null).default(null),
  /** The highest threat level won with each build, by the build's id. One not in it has not won. */
  won: CountsSchema.catch({}).default({}),
  /** The threat level chosen last with each build, by the build's id. One not in it is at 0. */
  chose: CountsSchema.catch({}).default({}),
  run: SavedRunSchema.nullable().catch(null).default(null),
  /** Whatever the settings are. Their own shape checks them as they are read: see Saves.settings. */
  settings: z.record(z.string(), z.unknown()).catch({}).default({}),
});
export type Save = z.infer<typeof SaveSchema>;

export const emptySave = (): Save => SaveSchema.parse({});

/** How many past runs are kept. */
const PAST_KEPT = 10;

/** Adds what was met since the last time to the counts in the record. */
export function addCounts(
  to: Record<string, number>,
  now: Readonly<Record<string, number>>,
  before: Readonly<Record<string, number>>,
): void {
  for (const [id, times] of Object.entries(now)) {
    const more = times - (before[id] ?? 0);
    if (more > 0) to[id] = (to[id] ?? 0) + more;
  }
}

/** Adds a finished run to the record, and takes away the one in progress. */
export function recordRun(save: Save, run: PastRun): void {
  save.runs += 1;
  if (run.won) {
    save.wins += 1;
    save.best = save.best === null ? run.steps : Math.min(save.best, run.steps);
    const { buildId, level } = run;
    if (buildId !== null) save.won[buildId] = Math.max(save.won[buildId] ?? 0, level);
  }
  save.past = [run, ...save.past].slice(0, PAST_KEPT);
  save.run = null;
}

/**
 * A short text that changes whenever the content does, so a run saved with
 * other rooms or parts is not taken up again. It is a hash (FNV-1a), not a
 * secret: it only has to tell two versions apart.
 */
export function fingerprint(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}
