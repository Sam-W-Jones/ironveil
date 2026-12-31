import type { Tuning } from '../config/tuning';
import { createRng, type Rng } from '../sim/rng';
import type { LaunchFacts } from './facts';
import { afterLaunch, type Memory } from './memory';
import { namesIn, type LaunchLine, type LaunchSet } from './schema';

/** The one small thing an odd launch does differently. Nothing remarks on it. */
export const QUIRKS = ['ring-out', 'second-sled', 'doors-open', 'no-hiss'] as const;
export type Quirk = (typeof QUIRKS)[number];

/** The first ring that may be the one that does not light, and the last: near enough to be seen. */
const DARK_RINGS = [1, 3] as const;

/** What differs a little from one launch to the next: the staging, apart from the words. */
export interface Look {
  /** Which side of the mech the camera favours: 1 for its own left. */
  readonly side: 1 | -1;
  /** The number painted on the sled. */
  readonly number: number;
  /** Which ring stays dark, for `ring-out`. */
  readonly ring: number;
}

/** A launch as it will be played. */
export interface Plan {
  readonly set: LaunchSet;
  /** Its lines, with {place} and {enemy} filled in. */
  readonly lines: readonly LaunchLine[];
  /** Null for an ordinary launch. */
  readonly quirk: Quirk | null;
  readonly look: Look;
}

/** What `chance` needs of the tuning. */
type Odds = Pick<Tuning['launch'], 'oddChance' | 'oddPerExposure' | 'oddMost' | 'oddAfter'>;

/** Whether a set fits how the last run ended and what is known of it. */
export function fits(set: LaunchSet, facts: LaunchFacts): boolean {
  if (set.when !== 'any' && set.when !== facts.ending) return false;
  const names = namesIn(set);
  return (
    (!names.has('place') || facts.place !== null) && (!names.has('enemy') || facts.enemy !== null)
  );
}

/**
 * The chance that this launch is an odd one: none in the first few launches,
 * and none straight after another, and more after a mech that carried much of
 * the Veil into its last run.
 */
export function oddChance(odds: Odds, facts: LaunchFacts, memory: Memory): number {
  if (memory.launches < odds.oddAfter || memory.lastOdd) return 0;
  // Only a mech that was lost or called back carried anything to the end.
  const carried = facts.ending === 'lost' || facts.ending === 'ended' ? facts.exposure : 0;
  return Math.min(odds.oddMost, odds.oddChance + odds.oddPerExposure * carried);
}

/** Picks one of the sets that fit, and none heard before the others of them have been. */
function pick(pool: readonly LaunchSet[], memory: Memory, rng: Rng): LaunchSet | null {
  const fresh = pool.filter(({ id }) => !memory.heard.includes(id));
  const from = fresh.length > 0 ? fresh : pool;
  return from[rng.int(0, from.length - 1)] ?? null;
}

const fill = (text: string, { place, enemy }: LaunchFacts): string =>
  text.replace('{place}', place ?? '').replace('{enemy}', enemy ?? '');

/**
 * Chooses the launch: from the sets that fit how the last run ended, or now
 * and then from the odd ones that fit in the same way. `seed` fixes the draw,
 * for the tests. The memory it returns is what to keep, once this one is played.
 */
export function drawLaunch(
  sets: readonly LaunchSet[],
  facts: LaunchFacts,
  memory: Memory,
  odds: Odds,
  seed: number,
): { readonly plan: Plan; readonly memory: Memory } {
  const rng = createRng(seed);
  const fitting = sets.filter((set) => fits(set, facts));
  const odd = fitting.filter((set) => set.odd === true);
  const plain = fitting.filter((set) => set.odd !== true);
  const wantsOdd = odd.length > 0 && rng.next() < oddChance(odds, facts, memory);
  // The pool that was left to draw from had every set heard: it begins again.
  const fresh = (pool: readonly LaunchSet[]): Memory =>
    pool.every(({ id }) => memory.heard.includes(id))
      ? { ...memory, heard: memory.heard.filter((id) => !pool.some((set) => set.id === id)) }
      : memory;
  const pool = wantsOdd ? odd : plain;
  const before = fresh(pool);
  const set = pick(pool, before, rng);
  if (!set) throw new Error('no launch set fits: launches.json is checked for this');
  const isOdd = set.odd === true;
  const quirk = isOdd ? (QUIRKS[rng.int(0, QUIRKS.length - 1)] ?? null) : null;
  const look: Look = {
    side: rng.next() < 0.5 ? 1 : -1,
    number: rng.int(1, 29),
    ring: rng.int(...DARK_RINGS),
  };
  const lines = set.lines.map(({ who, text }) => ({ who, text: fill(text, facts) }));
  return { plan: { set, lines, quirk, look }, memory: afterLaunch(before, set.id, isOdd) };
}
