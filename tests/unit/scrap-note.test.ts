import { describe, expect, it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import { ScrapNote } from '../../src/game/scrapNote';
import { makeRun, press } from './runWorlds';

const tuning = defaultTuning();

describe('your scrap under the map', () => {
  it('shows for a while after it changes, and not before', () => {
    const { world, run } = makeRun(3);
    run.scrap = 2;
    const note = new ScrapNote();
    const next = (ms: number) => note.update(world, ms, tuning);
    expect(next(16)).toBeNull();
    run.scrap = 6;
    expect(next(16)?.text).toBe('SCRAP 6');
    expect(next(tuning.scrap.showMs / 2)).toEqual({ text: 'SCRAP 6', alpha: 1 });
    expect(next(tuning.scrap.showMs / 2)).toBeNull();
  });

  it('waits behind the bay, which shows it itself', () => {
    const { world, run } = makeRun(3);
    const note = new ScrapNote();
    note.update(world, 16, tuning);
    press(world, { interact: true });
    expect(world.refit).not.toBeNull();
    run.scrap = 4;
    for (let i = 0; i < 3; i++) expect(note.update(world, 5000, tuning)).toBeNull();
    world.refit = null;
    expect(note.update(world, 500, tuning)?.text).toBe('SCRAP 4');
  });
});
