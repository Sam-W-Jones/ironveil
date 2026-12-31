import { tuning } from '../src/config/tuning';
import { loadBuiltInContent } from '../src/data/content';
import { drawLaunch, QUIRKS, type Plan } from '../src/launch/draw';
import { loadBuiltInLaunches } from '../src/launch/loadLaunches';
import { noMemory } from '../src/launch/memory';
import { schedule, type Slot } from '../src/launch/schedule';
import { takeNamed } from '../src/launch/takes';
import { cuesOf, type Cues } from '../src/launch/timeline';
import { SLOT_NAMES, type Build, type SlotName } from '../src/sim/build';

const isSlot = (name: string): name is SlotName => (SLOT_NAMES as readonly string[]).includes(name);

/**
 * The launch an address asks for, for the pages that draw it and that render its sound:
 * ?build= one of the starting builds, and ?rightArm=arc-blade and so on for any slot;
 * ?seed= and ?quirk=, with ?ring= for which one stays dark; ?score= for its music, and any
 * tuning value by its name, as ?launchMusic.room=0.4.
 */
export function planOf(query: URLSearchParams): {
  readonly plan: Plan;
  readonly cues: Cues;
  readonly slots: readonly Slot[];
  readonly build: Build;
  readonly content: ReturnType<typeof loadBuiltInContent>;
} {
  tuning.launchMusic.take = takeNamed(query.get('score')) ?? tuning.launchMusic.take;
  const groups = tuning as unknown as Record<string, Record<string, number | string>>;
  for (const [name, value] of query) {
    const [group = '', key = ''] = name.split('.');
    if (typeof groups[group]?.[key] === 'number') groups[group][key] = Number(value);
  }
  const content = loadBuiltInContent();
  const start = content.builds.get(query.get('build') ?? 'start');
  if (!start) throw new Error('no such build');
  const build: Build = { ...start.slots };
  for (const [name, id] of query) if (isSlot(name)) Object.assign(build, { [name]: id || null });
  const facts = { ending: 'first', place: null, enemy: null, exposure: 0 } as const;
  const seed = Number(query.get('seed') ?? 1);
  const { plan } = drawLaunch(loadBuiltInLaunches(), facts, noMemory(), tuning.launch, seed);
  const quirk = QUIRKS.find((name) => name === query.get('quirk')) ?? null;
  const look = { ...plan.look, ring: Number(query.get('ring') ?? plan.look.ring) };
  const { slots, end } = schedule(plan.lines, tuning.launch, tuning.words);
  return {
    plan: { ...plan, quirk, look },
    cues: cuesOf(end, tuning.launch),
    slots,
    build,
    content,
  };
}
