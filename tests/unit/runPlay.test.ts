import { describe, expect, it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import { loadBuiltInContent } from '../../src/data/content';
import type { PlayerInput } from '../../src/sim/player';
import { createWorld, step, type World } from '../../src/sim/world';
import { playRun, type FightRecord } from './runBot';

/** Whole runs, played by the bot in runBot.ts. */

const newRun = (seed: number, invulnerable: boolean): World =>
  createWorld({
    seed,
    tuning: defaultTuning(),
    content: loadBuiltInContent(),
    mode: 'run',
    invulnerable,
  });

/** No fight may take the bot longer than this, in seconds. The longest, against a boss, takes about 90. */
const FIGHT_LIMIT = 180;

/** Long enough for a slow machine, in ms. */
const TIMEOUT = 30_000;

/** Everything about a world that a player could see or that decides what comes next. */
const stateOf = (world: World): string => {
  const { run, player, enemies, floor, tally, tick, rng, enemyBullets, playerBullets } = world;
  const shots = [enemyBullets, playerBullets].map(({ count, x, y }) => [
    count,
    [...x.subarray(0, count)],
    [...y.subarray(0, count)],
  ]);
  return JSON.stringify([run, player, enemies, floor, tally, tick, rng, shots]);
};

const isTooLong = ({ seconds }: FightRecord): boolean => seconds > FIGHT_LIMIT;

describe('a whole run', () => {
  // The slowest tests here, at a second or so each. Forty seeds were played
  // this way when it was written, and all forty finished.
  it.each([1, 2, 3])(
    'can be finished: seed %i, with no fight that drags on',
    (seed) => {
      const world = newRun(seed, true);
      const fights = playRun(world, { fightLimit: FIGHT_LIMIT });
      expect(fights.filter(isTooLong)).toEqual([]);
      const run = world.run!;
      expect(run.ended).toBe('won');
      expect(run.sector).toBe(2);
      // It clears every fight on the way: 17, three bosses, and any elite rooms.
      expect(run.stats.roomsCleared).toBeGreaterThanOrEqual(20);
      expect(run.stats.roomsCleared).toBe(fights.length);
      expect(run.stats.partsFitted).toBeGreaterThan(0);
    },
    TIMEOUT,
  );

  it.each([1, 2, 3])(
    'ends the same way twice from the same seed and inputs, hits, refits and all: seed %i',
    (seed) => {
      const world = newRun(seed, false);
      const inputs: PlayerInput[] = [];
      const fights = playRun(world, {
        fightLimit: FIGHT_LIMIT,
        onStep: (input) => inputs.push(input),
      });
      expect(fights.filter(isTooLong)).toEqual([]);
      expect(world.run!.ended).not.toBeNull();
      expect(world.run!.stats.damageTaken).toBeGreaterThan(0);
      const twin = newRun(seed, false);
      for (const input of inputs) step(twin, input);
      expect(stateOf(twin)).toBe(stateOf(world));
    },
    TIMEOUT,
  );
});
