import { describe, expect, it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import { loadBuiltInContent } from '../../src/data/content';
import type { Build } from '../../src/sim/build';
import { NO_INPUT, type PlayerInput } from '../../src/sim/player';
import { isCalm, resumeRun, takeSnapshot } from '../../src/sim/snapshot';
import { step, type World } from '../../src/sim/world';
import { makeRun, wait } from './runWorlds';

/** A run with any of Phase 12's heads and back parts is saved and taken up again, and goes on step for step. */

const seen = ({ run, player, tick, floor, field, rng }: World) => ({
  tick,
  run: run && { ...run, loot: run.loot.state },
  ...{ player, floor, beams: field.beams, wards: field.wards, rng: rng.state },
});

/** Firing off and on, walking, dashing and pressing Q, the same way each time. */
function play(world: World, steps: number): void {
  for (let i = 0; i < steps; i++) {
    const input: PlayerInput = {
      ...NO_INPUT,
      moveX: i % 200 < 100 ? 1 : -1,
      fire: i % 90 < 60,
      dash: i % 50 === 20,
      ability: i % 70 === 30,
      aimAt: { x: 640 + 200 * Math.cos(i / 30), y: 360 + 200 * Math.sin(i / 30) },
    };
    step(world, input);
  }
}

const BUILDS: Readonly<Record<string, Partial<Build>>> = {
  'a rack, half empty': {
    leftArm: 'missile-pod',
    back: 'missile-rack^decoys',
    head: 'laser-sight',
  },
  'a bank and two beams': {
    leftArm: 'beam-cutter',
    rightArm: 'beam-cutter',
    back: 'capacitor-bank',
  },
  'a feed': { leftArm: 'autocannon', rightArm: 'scattergun', back: 'cross-feed^handover' },
  'a cradle': { leftArm: 'autocannon', back: 'drone-cradle^expendable', head: 'fire-director' },
  'jets that lift': { leftArm: 'echo-carbine', back: 'vector-jets^updraft', head: 'pyrometer' },
  'a thrown shield': { leftArm: 'arc-blade', rightArm: 'bulwark-shield', head: 'near-sight' },
  'fins and a grave': {
    leftArm: 'rotary-cannon',
    back: 'razor-fins',
    head: 'prospector^gravegoods',
  },
};

describe('a run with what Phase 12 adds', () => {
  it.each(Object.entries(BUILDS))('is taken up again as it was, with %s', (_, build) => {
    const { world } = makeRun(4);
    Object.assign(world.player.build, build);
    world.floor.heaps.push({ x: 300, y: 200, scrap: 3 });
    play(world, 130);
    for (let i = 0; i < 600 && !isCalm(world); i++) wait(world, 1);
    const snapshot = takeSnapshot(world)!;
    expect(snapshot).not.toBeNull();
    const options = { tuning: defaultTuning(), content: loadBuiltInContent() };
    const again = resumeRun(options, structuredClone(snapshot));
    expect(seen(again)).toEqual(seen(world));
    play(world, 240);
    play(again, 240);
    expect(seen(again)).toEqual(seen(world));
  });
});
