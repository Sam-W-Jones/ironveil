import { describe, expect, it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import { loadBuiltInContent } from '../../src/data/content';
import { NO_INPUT, type PlayerInput } from '../../src/sim/player';
import { createWorld, step, type World } from '../../src/sim/world';
import { openRoom, put } from './foes';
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

/** No fight may take the bot longer than this, in seconds. The longest, a Bulwark with a Warden or the Loom, take about 100 at most. */
const FIGHT_LIMIT = 180;

/** Long enough for a slow machine, in ms. */
const TIMEOUT = 30_000;

/** Everything about a world that a player could see or that decides what comes next. */
const stateOf = (world: World): string => {
  const { run, player, enemies, floor, tally, tick, rng, shells } = world;
  const { enemyBullets, playerBullets } = world;
  const shots = [enemyBullets, playerBullets].map(({ count, x, y }) => [
    count,
    [...x.subarray(0, count)],
    [...y.subarray(0, count)],
  ]);
  return JSON.stringify([run, player, enemies, floor, tally, tick, rng, shells, shots]);
};

const isTooLong = ({ seconds }: FightRecord): boolean => seconds > FIGHT_LIMIT;

describe('a whole run', () => {
  // The slowest tests here, at a second or so each. Sixty-nine seeds were played
  // this way when the enemies were written, and all of them finished.
  it.each([1, 2])(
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

  it.each([1, 2])(
    'ends the same way twice from the same seed and inputs, hits, refits and all: seed %i',
    (seed) => {
      const world = newRun(seed, false);
      const inputs: PlayerInput[] = [];
      // No limit on a fight here: a mech with an arm shot off is slow to win one.
      playRun(world, { onStep: (input) => inputs.push(input) });
      expect(world.run!.ended).not.toBeNull();
      expect(world.run!.stats.damageTaken).toBeGreaterThan(0);
      const twin = newRun(seed, false);
      for (const input of inputs) step(twin, input);
      expect(stateOf(twin)).toBe(stateOf(world));
    },
    TIMEOUT,
  );
});

describe('every kind of enemy', () => {
  /** A crowd with one of each, elites among them, played for 20 s while you walk about. */
  const crowd = (seed: number): string => {
    const world = openRoom({ seed, cover: [{ x: 500, y: 200, w: 60, h: 160 }] });
    const ids = [...world.content.enemies.keys()];
    const traits = [undefined, ...world.content.elites.keys()];
    ids.forEach((id, k) => {
      const at = { x: 120 + 300 * (k % 4), y: 120 + 300 * Math.floor(k / 4) };
      const boss = world.content.enemies.get(id)!.rank === 'boss';
      put(world, id, at, { trait: boss ? undefined : traits[k % traits.length], idle: 0 });
    });
    const ways = [NO_INPUT, { ...NO_INPUT, moveX: 1 }, { ...NO_INPUT, moveY: -1, fire: true }];
    for (let n = 0; n < 1200; n++) step(world, ways[Math.floor(n / 50) % ways.length]!);
    expect(world.tally.enemyVolleys).toBeGreaterThan(50);
    return stateOf(world);
  };

  it(
    'does the same again from the same seed and inputs, and not from another seed',
    () => {
      const state = crowd(11);
      expect(crowd(11)).toBe(state);
      expect(crowd(12)).not.toBe(state);
    },
    TIMEOUT,
  );
});
