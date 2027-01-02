import { describe, expect, it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import { loadBuiltInContent } from '../../src/data/content';
import {
  emptySave,
  fingerprint,
  recordRun,
  RUN_VERSION,
  SaveSchema,
  type PastRun,
} from '../../src/save/record';
import { SaveStore } from '../../src/save/saveStore';
import { NO_INPUT } from '../../src/sim/player';
import { visit } from '../../src/sim/run';
import { isSafe, resumeRun, takeSnapshot, type RunSnapshot } from '../../src/sim/snapshot';
import { step, type World } from '../../src/sim/world';
import { playRun } from './runBot';
import { makeRun, setLoot, wait } from './runWorlds';
import { memory } from './shelves';

/** What the browser's storage does to a snapshot. */
const stored = (snapshot: RunSnapshot): RunSnapshot =>
  JSON.parse(JSON.stringify(snapshot)) as RunSnapshot;

const resume = (snapshot: RunSnapshot, invulnerable = true): World => {
  const world = resumeRun(
    { tuning: defaultTuning(), content: loadBuiltInContent(), invulnerable },
    stored(snapshot),
  );
  world.tuning.salvage.dropChance = 0;
  // As makeRun does for the world it was taken from: a win or a kill would otherwise roll a part the first never had.
  setLoot(world, 0);
  return world;
};

/** Everything in a world that decides what happens next, without the content it shares. */
const stateOf = ({
  tick,
  rng,
  phantomRng,
  run,
  player,
  enemies,
  floor,
  tally,
  spawner,
  arena,
}: World) => ({
  tick,
  rng: rng.state,
  phantomRng: phantomRng.state,
  run,
  player,
  floor,
  tally,
  spawner,
  arena,
  enemies: enemies.map(({ def, ...rest }) => ({ ...rest, def: def.id })),
});

describe('a saved run', () => {
  it('plays on exactly as it would have', () => {
    for (const seed of [2, 11]) {
      const { world } = makeRun(seed);
      playRun(world, { maxSteps: 60 * 90 });
      while (!takeSnapshot(world)) playRun(world, { maxSteps: 1 });
      const again = resume(takeSnapshot(world)!);
      expect(stateOf(again)).toEqual(stateOf(world));
      const inputs: Parameters<typeof step>[1][] = [];
      playRun(world, { maxSteps: 60 * 60, onStep: (input) => inputs.push(structuredClone(input)) });
      for (const input of inputs) step(again, input);
      expect(stateOf(again)).toEqual(stateOf(world));
    }
  });

  it('is only taken while the world is calm, whatever you are firing at the walls', () => {
    const { world, run } = makeRun(4);
    expect(takeSnapshot(world)).not.toBeNull();
    // A salvage bay has no crates.
    visit(world, 0, 'bay');
    step(world, { ...NO_INPUT, fire: true, aimAt: { x: 0, y: 0 } });
    expect(world.playerBullets.count).toBeGreaterThan(0);
    expect(takeSnapshot(world)).not.toBeNull();
    visit(world, 0, 'fight');
    expect(run.phase).toBe('arriving');
    expect(takeSnapshot(world)).not.toBeNull();
    wait(world, 60);
    expect(run.phase).toBe('fighting');
    expect(takeSnapshot(world)).toBeNull();
    run.ended = 'lost';
    expect(takeSnapshot(world)).toBeNull();
  });

  it('waits for your shots to land where a crate stands, but you may look something up', () => {
    const { world } = makeRun(4);
    expect(world.crates.length).toBeGreaterThan(0);
    step(world, { ...NO_INPUT, fire: true, aimAt: { x: 0, y: 0 } });
    expect(world.playerBullets.count).toBeGreaterThan(0);
    expect(takeSnapshot(world)).toBeNull();
    expect(isSafe(world)).toBe(true);
    wait(world, 180);
    expect(takeSnapshot(world)).not.toBeNull();
  });

  it('is a copy, on both sides', () => {
    const { world } = makeRun(4);
    const snapshot = takeSnapshot(world)!;
    const before = JSON.stringify(snapshot);
    wait(world, 5);
    wait(resumeRun({ tuning: defaultTuning(), content: loadBuiltInContent() }, snapshot), 5);
    expect(JSON.stringify(snapshot)).toBe(before);
  });

  it('has the shape its version stands for', () => {
    // If this fails, the state has gained or lost a field. Add one to
    // RUN_VERSION, so that older saves are dropped, and put the new list here. Or
    // put the change right in src/save/olderRuns.ts, for runs of the last version.
    // An empty object counts as a field of its own: counts by id start as one.
    const names = (value: unknown, path = ''): string[] =>
      value === null ||
      typeof value !== 'object' ||
      Array.isArray(value) ||
      Object.keys(value).length === 0
        ? [path]
        : Object.entries(value).flatMap(([key, inner]) => names(inner, `${path}.${key}`));
    const shape = fingerprint(
      names(takeSnapshot(makeRun(4).world))
        .sort()
        .join(),
    );
    expect([RUN_VERSION, shape]).toMatchInlineSnapshot(`
      [
        12,
        "046f857f",
      ]
    `);
  });
});

const past = (seed: number, won: boolean, steps: number): PastRun => ({
  seed,
  won,
  steps,
  sector: 1,
  kills: 0,
  level: 0,
  buildId: null,
});

describe('the record', () => {
  it('counts runs, keeps the last ten and the fastest win', () => {
    const save = emptySave();
    for (let i = 0; i < 12; i++) recordRun(save, past(i, i % 4 === 0, 1000 - i));
    expect(save).toMatchObject({ runs: 12, wins: 3, best: 992, run: null });
    expect(save.past.map(({ seed }) => seed)).toEqual([11, 10, 9, 8, 7, 6, 5, 4, 3, 2]);
  });

  it('keeps the highest threat level won with each build', () => {
    const save = emptySave();
    const run = (won: boolean, level: number, buildId: string | null): void =>
      recordRun(save, { ...past(1, won, 900), level, buildId });
    run(true, 2, 'light');
    run(true, 1, 'light');
    run(false, 5, 'light');
    run(true, 0, 'heavy');
    run(true, 4, null);
    expect(save.won).toEqual({ light: 2, heavy: 0 });
  });

  it('reads the runs of a record from before threat levels', () => {
    const { level, buildId, ...old } = past(5, true, 900);
    expect([level, buildId]).toEqual([0, null]);
    expect(SaveSchema.parse({ past: [old] }).past).toEqual([past(5, true, 900)]);
  });

  it('comes back as it was written', () => {
    const shelf = memory();
    const store = new SaveStore(() => shelf);
    store.save.parts['autocannon'] = 3;
    recordRun(store.save, past(5, true, 900));
    store.write();
    expect(new SaveStore(() => shelf).save).toEqual(store.save);
  });

  it('keeps what still makes sense of a record with a bad piece', () => {
    const old = { parts: { autocannon: 2 }, runs: 'many', run: { version: 0 }, extra: 1 };
    expect(SaveSchema.parse(old)).toEqual({ ...emptySave(), parts: { autocannon: 2 } });
  });

  it('drops a run whose inside the menus could not read', () => {
    const run = { version: RUN_VERSION, content: 'x', state: { run: { seed: 'seven' } } };
    expect(SaveSchema.parse({ runs: 2, run })).toEqual({ ...emptySave(), runs: 2 });
  });

  it('puts a record it cannot read aside, and begins another', () => {
    const shelf = memory({ 'ironveil.save': '{ not json' });
    const store = new SaveStore(() => shelf);
    expect(store.save).toEqual(emptySave());
    store.write();
    expect(shelf.held['ironveil.save.unread']).toBe('{ not json');
  });

  it('plays on where storage is refused', () => {
    const store = new SaveStore(() => {
      throw new Error('denied');
    });
    store.write();
    expect(store.save).toEqual(emptySave());
    expect(store.works).toBe(false);
  });
});

describe('what a past run notes of how it ended', () => {
  it('keeps what destroyed the mech, whether it was ended from the menu and its exposure', () => {
    const save = emptySave();
    recordRun(save, { ...past(3, false, 700), by: 'ram', quit: false, exposure: 2 });
    expect(SaveSchema.parse(JSON.parse(JSON.stringify(save))).past[0]).toMatchObject({
      by: 'ram',
      quit: false,
      exposure: 2,
    });
  });

  it('drops a note that is of the wrong kind and keeps the run', () => {
    const run = { ...past(3, false, 700), by: 7, quit: 'yes', exposure: -1 };
    expect(SaveSchema.parse({ past: [run] }).past).toEqual([past(3, false, 700)]);
  });
});
