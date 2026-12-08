import { describe, expect, it } from 'vitest';
import { isFiring, startPattern, stepEmitter } from '../../src/sim/patterns';
import { Rng } from '../../src/sim/rng';
import {
  createRun,
  expectAngles,
  headings,
  muzzle,
  pattern,
  room,
  run,
  volleySteps,
} from './patternRun';

/** When each volley of a pattern fires, and how spin turns it. */
describe('volleys', () => {
  it('fires each volley on time, the first in the step the pattern starts', () => {
    const { counts, emitter } = run(pattern({ volleys: 3, volleyIntervalMs: 100 }), 30);
    // 100 ms is exactly 6 steps.
    expect(volleySteps(counts)).toEqual([0, 6, 12]);
    expect(counts.at(-1)).toBe(3);
    expect(isFiring(emitter)).toBe(false);
  });

  it('fires a volley due part way through a step in the first step after its time', () => {
    // 125 ms is 7.5 steps, so the volleys come 8 and 7 steps apart in turn.
    const eighth = run(pattern({ volleys: 5, volleyIntervalMs: 125 }), 40);
    expect(volleySteps(eighth.counts)).toEqual([0, 8, 15, 23, 30]);
    // 70 ms is 4.2 steps.
    const odd = run(pattern({ volleys: 6, volleyIntervalMs: 70 }), 30);
    expect(volleySteps(odd.counts)).toEqual([0, 5, 9, 13, 17, 21]);
  });

  it('fires a volley due exactly on a step in that step, with no rounding error', () => {
    // 50 × 37 ms is 1850 ms, exactly step 111. Counted as 50 × 2.22 steps it
    // comes out a hair over 111, which would fire it a step late.
    const { counts } = run(pattern({ volleys: 51, volleyIntervalMs: 37 }), 120);
    expect(volleySteps(counts).at(-1)).toBe(111);
  });

  it('says how many volleys each step fired, counting those due together', () => {
    const { bullets, emitter } = createRun();
    const step = () => stepEmitter(emitter, muzzle(), bullets, room(), new Rng(1));
    // 5 ms apart: the first fires at once, and the other two in the next step.
    startPattern(emitter, pattern({ volleys: 3, volleyIntervalMs: 5 }));
    expect(Array.from({ length: 3 }, step)).toEqual([1, 2, 0]);
    startPattern(emitter, pattern({ volleys: 2, volleyIntervalMs: 100 }));
    expect(Array.from({ length: 8 }, step)).toEqual([1, 0, 0, 0, 0, 0, 1, 0]);
  });

  it('keeps firing until its last volley, then idles', () => {
    const { bullets, emitter } = createRun();
    startPattern(emitter, pattern({ volleys: 3, volleyIntervalMs: 100 }));
    for (let i = 0; i < 12; i++) {
      expect(isFiring(emitter), `step ${i}`).toBe(true);
      stepEmitter(emitter, muzzle(), bullets, room(), new Rng(1));
    }
    stepEmitter(emitter, muzzle(), bullets, room(), new Rng(1));
    expect(isFiring(emitter)).toBe(false);
    // An idle emitter fires nothing.
    stepEmitter(emitter, muzzle(), bullets, room(), new Rng(1));
    expect(bullets.count).toBe(3);
  });

  it('turns each volley by spinDegPerSec for each second since the first', () => {
    const def = pattern({ volleys: 3, volleyIntervalMs: 100, spinDegPerSec: 90 });
    const { bullets } = run(def, 13, muzzle({ facing: 0 }));
    // 90° a second is 9° every 100 ms.
    expectAngles(headings(bullets), [0, 9, 18]);
  });

  it('turns a whole volley together, keeping its spread', () => {
    const def = pattern({
      bulletsPerVolley: 3,
      spreadDeg: 20,
      volleys: 2,
      volleyIntervalMs: 500,
      spinDegPerSec: -40,
    });
    const { bullets } = run(def, 31, muzzle({ facing: 0 }));
    expectAngles(headings(bullets), [350, 0, 10, 330, 340, 350]);
  });

  it('starts again from its first volley when started again', () => {
    const def = pattern({ volleys: 3, volleyIntervalMs: 100 });
    const { bullets, emitter } = createRun();
    startPattern(emitter, def);
    const counts: number[] = [];
    for (let i = 0; i < 30; i++) {
      // Restarted in step 8, after two of its three volleys.
      if (i === 8) startPattern(emitter, def);
      stepEmitter(emitter, muzzle(), bullets, room(), new Rng(1));
      counts.push(bullets.count);
    }
    expect(volleySteps(counts)).toEqual([0, 6, 8, 14, 20]);
  });
});
