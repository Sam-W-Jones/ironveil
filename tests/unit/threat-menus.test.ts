import { describe, expect, it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import { lateEliteNote } from '../../src/codex/traits';
import { loadBuiltInContent } from '../../src/data/content';
import { levelsWon, startingBuilds } from '../../src/menu/startingBuilds';
import { summaryModel } from '../../src/menu/summaryModel';
import { emptySave, recordRun, SaveSchema } from '../../src/save/record';
import { Saves } from '../../src/save/saves';
import { SaveStore } from '../../src/save/saveStore';
import { endRun } from '../../src/sim/run';
import { openLevel } from '../../src/sim/threat';
import { createWorld } from '../../src/sim/world';
import { memory } from './shelves';

const content = loadBuiltInContent();

describe('the threat levels a build may be started at', () => {
  it('are none until it has won, and one past the highest won, up to the last', () => {
    expect(openLevel(undefined, 8)).toBe(0);
    expect(openLevel(0, 8)).toBe(1);
    expect(openLevel(3, 8)).toBe(4);
    expect(openLevel(8, 8)).toBe(8);
  });

  it('are listed for each build with the level chosen last, never past the open ones', () => {
    const none = startingBuilds(content, {});
    expect(none.map(({ open, level }) => [open, level])).toEqual([
      [0, 0],
      [0, 0],
      [0, 0],
    ]);
    const some = startingBuilds(content, {}, { won: { start: 1 }, chose: { start: 5 } });
    expect(some[0]).toMatchObject({ id: 'start', open: 2, level: 2 });
    const chose = startingBuilds(content, {}, { won: { start: 4 }, chose: { start: 3 } });
    expect(chose[0]).toMatchObject({ open: 5, level: 3 });
  });

  it('are shown on the title for each build that has won, by name', () => {
    expect(levelsWon(content, {})).toEqual([]);
    expect(levelsWon(content, { heavy: 2, start: 0 })).toEqual([
      { name: 'Standard', level: 0 },
      { name: expect.any(String), level: 2 },
    ]);
    // A record with a level past the last, however it came, is not shown as one.
    expect(levelsWon(content, { start: 99 })).toEqual([{ name: 'Standard', level: 8 }]);
  });
});

describe('what the record keeps of threat levels', () => {
  it('has the highest level won with a build, and a loss opens nothing', () => {
    const save = emptySave();
    const run = { seed: 1, steps: 10, kills: 0, sector: 3, buildId: 'start' };
    recordRun(save, { ...run, won: true, level: 2 });
    recordRun(save, { ...run, won: true, level: 1 });
    recordRun(save, { ...run, won: false, level: 5 });
    expect(save.won).toEqual({ start: 2 });
  });

  it('remembers the level chosen for each build, and reads a record that has none', () => {
    const shelf = memory();
    const page = () =>
      new Saves(new SaveStore(() => shelf), { tuning: defaultTuning(), content }, () => undefined);
    const first = page();
    first.choose('start', 3);
    first.choose('heavy', 1);
    expect(page().chosen()).toEqual({ start: 3, heavy: 1 });
    expect(SaveSchema.parse({ chose: 'nonsense' }).chose).toEqual({});
    expect(emptySave().chose).toEqual({});
  });

  it('says what a win opens, once, and only for a run that counts', () => {
    const store = new SaveStore(() => memory());
    const saves = new Saves(store, { tuning: defaultTuning(), content }, () => undefined);
    const begin = (level: number, keeping?: 'codex') =>
      saves.newRun({ seed: 3, buildId: 'start', level, keeping });
    begin(0);
    expect(saves.opened()).toBe(1);
    store.save.won.start = 0;
    begin(0);
    expect(saves.opened()).toBeNull();
    begin(1);
    expect(saves.opened()).toBe(2);
    begin(1, 'codex');
    expect(saves.opened()).toBeNull();
    store.save.won.start = 7;
    begin(8);
    expect(saves.opened()).toBeNull();
    begin(7);
    expect(saves.opened()).toBeNull();
  });
});

describe('the summary at a threat level', () => {
  const ended = (level: number, how: 'won' | 'lost') => {
    const world = createWorld({
      seed: 4,
      tuning: defaultTuning(),
      content: loadBuiltInContent(),
      mode: 'run',
      buildId: 'start',
      level,
    });
    endRun(world, world.run!, how);
    return world;
  };

  it('names the level above 0, and says nothing of one at 0', () => {
    const rows = (level: number) => Object.fromEntries(summaryModel(ended(level, 'lost'))!.rows);
    expect(rows(3)).toMatchObject({ 'Threat level': '3' });
    expect(rows(0)).not.toHaveProperty('Threat level');
  });

  it('says what a win opened, and nothing for a loss or when it opened none', () => {
    expect(summaryModel(ended(2, 'won'), 3)!.opens).toBe(
      'Threat level 3 is now open with the Standard build.',
    );
    expect(summaryModel(ended(2, 'won'), null)!.opens).toBeNull();
    expect(summaryModel(ended(2, 'lost'), 3)!.opens).toBeNull();
  });
});

describe('the codex on late elites', () => {
  it('says where an elite has two traits, from the data', () => {
    expect(lateEliteNote(content)).toBe(
      'Elites have two of these in Deep Floor, and anywhere from threat level 4 on.',
    );
  });
});
