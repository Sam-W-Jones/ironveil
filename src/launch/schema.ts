import * as z from 'zod';
import { check, ContentError } from '../data/checks';

/** The words said as a run is launched, and the checks they go through when the game starts. */

/** How the last run ended, which decides what may be said. `any` fits all of them. */
export const WHEN = ['first', 'lost', 'ended', 'won', 'any'] as const;
export type When = (typeof WHEN)[number];

/** The ways a launch may have been, and so which sets fit the next one. */
export type Ending = Exclude<When, 'any'>;

/** What a line may name, in braces. */
export const PLACEHOLDERS = ['place', 'enemy'] as const;
export type Placeholder = (typeof PLACEHOLDERS)[number];

/** Who speaks: Control, the pilot, or nobody, for a line with no name beside it. */
export const WHO = ['control', 'pilot'] as const;

const LineSchema = z.strictObject({
  who: z.enum(WHO).nullable(),
  text: z.string().min(1),
});
export type LaunchLine = Readonly<z.infer<typeof LineSchema>>;

const LaunchSetSchema = z.strictObject({
  id: z.string().min(1),
  when: z.enum(WHEN),
  /** Marks a set that is only heard now and then. */
  odd: z.boolean().optional(),
  lines: z.array(LineSchema).min(1).max(4),
});
export type LaunchSet = Readonly<z.infer<typeof LaunchSetSchema>>;

const BRACES = /\{([^{}]*)\}/g;

/** What each line of a set names, once each. */
export function namesIn(set: Pick<LaunchSet, 'lines'>): ReadonlySet<Placeholder> {
  const names = new Set<Placeholder>();
  for (const { text } of set.lines) {
    for (const [, name] of text.matchAll(BRACES)) names.add(name as Placeholder);
  }
  return names;
}

/** Checks the file: the shape of each set, each id once, and every name in braces one the game can fill. */
export function parseLaunches(file: unknown): readonly LaunchSet[] {
  const sets = check('launches.json', z.array(LaunchSetSchema), file);
  const seen = new Set<string>();
  for (const set of sets) {
    if (seen.has(set.id)) throw new ContentError(`launches.json: the id "${set.id}" is used twice`);
    seen.add(set.id);
    for (const { text } of set.lines) {
      const plain = text.replace(BRACES, '');
      if (/[{}]/.test(plain)) throw new ContentError(`launches.json: ${set.id} has a stray brace`);
    }
    for (const name of namesIn(set)) {
      if (!PLACEHOLDERS.includes(name)) {
        throw new ContentError(`launches.json: ${set.id} names {${name}}, which is not known`);
      }
    }
    // Nothing is known before a first run, so a set for it could never be filled in.
    if (set.when === 'first' && namesIn(set).size > 0) {
      throw new ContentError(`launches.json: ${set.id} is for a first launch and names something`);
    }
  }
  // Every ending needs a set that is always drawable, or a launch could have nothing to say.
  for (const ending of ['first', 'lost', 'ended', 'won'] as const) {
    const plain = sets.some(
      (set) => set.odd !== true && set.when === ending && namesIn(set).size === 0,
    );
    if (!plain) throw new ContentError(`launches.json: no plain set for "${ending}"`);
  }
  return sets;
}
