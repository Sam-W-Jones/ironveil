import { describe, expect, it } from 'vitest';
import { defaultTuning, type Tuning } from '../../src/config/tuning';
import { loadBuiltInContent } from '../../src/data/content';
import { DEFAULT_BUILD_ID, SLOT_NAMES, type Build, type SlotName } from '../../src/sim/build';
import type { PlayerInput } from '../../src/sim/player';
import { isCalm, resumeRun, takeSnapshot, type RunSnapshot } from '../../src/sim/snapshot';
import { createWorld, statsOf, step, type World } from '../../src/sim/world';
import { RunBot } from './runBot';
import { setLoot } from './runWorlds';

/** Whole runs with the Veil-touched parts of Phase 5, and what exposure must leave alone. */

const TIMEOUT = 60_000;
const START = loadBuiltInContent().builds.get(DEFAULT_BUILD_ID)!.slots;

/** Each part, alone on the starting build. */
const VEIL: readonly [string, Partial<Build>][] = [
  ['null-core', { core: 'null-core' }],
  ['slip-legs', { legs: 'slip-legs' }],
  ['echo-carbine', { leftArm: 'echo-carbine' }],
  ['hollow-lance', { leftArm: 'hollow-lance' }],
  ['second-sight', { head: 'second-sight' }],
  ['stillness', { back: 'stillness' }],
];
const ALL: Partial<Build> = {
  ...{ core: 'null-core', legs: 'slip-legs', head: 'second-sight', back: 'stillness' },
  ...{ leftArm: 'echo-carbine', rightArm: 'hollow-lance' },
};

function runWith(
  parts: Partial<Build>,
  {
    seed = 1,
    invulnerable = true,
    tune = undefined as ((tuning: Tuning) => void) | undefined,
  } = {},
): World {
  const tuning = defaultTuning();
  tune?.(tuning);
  const content = loadBuiltInContent();
  const build = { ...START, ...parts };
  return createWorld({ seed, tuning, content, mode: 'run', invulnerable, build });
}

/** Everything about a world that a player could see or that decides what comes next. */
const stateOf = (world: World): unknown => {
  const { run, player, enemies, floor, tally, tick, rng, phantomRng, shells, echoes } = world;
  const shots = [world.enemyBullets, world.playerBullets].map(({ count, x, y, phantom }) => [
    count,
    ...[x, y, phantom].map((column) => [...column.subarray(0, count)]),
  ]);
  const alive = enemies.map((enemy) => ({ ...enemy, def: enemy.def.id }));
  const all = [run, player, alive, floor, tally, tick, rng, phantomRng, shells, echoes, shots];
  // Through JSON, as a saved run goes: the order of its keys may differ, and nothing else.
  return JSON.parse(JSON.stringify(all));
};

/**
 * What the bot does next, dashing and pressing Q now and then, which it never
 * does by itself. It keeps the parts in `kept`: it would try others on.
 */
function inputOf(bot: RunBot, world: World, kept: readonly SlotName[]): PlayerInput {
  const input = bot.input();
  const { refit, tick } = world;
  if (refit) return kept.includes(refit.selected) ? { ...input, confirm: false } : input;
  if (world.enemies.length === 0) return input;
  return { ...input, dash: tick % 97 === 0, ability: tick % 61 === 0 };
}

const keptIn = (parts: Partial<Build>) => SLOT_NAMES.filter((slot) => parts[slot] !== undefined);

/** Plays until the run ends, or for this many steps. */
function playOn(world: World, parts: Partial<Build>, steps = 60 * 60 * 60): void {
  const bot = new RunBot(world);
  const kept = keptIn(parts);
  for (let n = 0; n < steps && !world.run!.ended; n++) step(world, inputOf(bot, world, kept));
}

describe('a whole run', () => {
  it.each(VEIL)(
    'can be won with a %s from the start, which the bot keeps',
    (id, parts) => {
      const world = runWith(parts);
      playOn(world, parts);
      expect(world.run!.ended).toBe('won');
      const [slot] = keptIn(parts);
      expect(world.player.build[slot!]).toBe(id);
      expect(statsOf(world).exposure).toBeGreaterThan(0);
      expect(world.tally).toMatchObject({ playerHits: 0, burns: 0 });
      if (id === 'echo-carbine') expect(world.tally.echoes).toBeGreaterThan(100);
      if (id === 'stillness') expect(world.tally.stills).toBeGreaterThan(10);
    },
    TIMEOUT,
  );

  it(
    'can be won with all six at once',
    () => {
      const world = runWith(ALL, { seed: 2 });
      playOn(world, ALL);
      expect(world.run!.ended).toBe('won');
      expect(statsOf(world).exposure).toBe(11);
    },
    TIMEOUT,
  );
});

describe('a run with every Veil-touched part', () => {
  it(
    'always plays the same from the same seed and inputs',
    () => {
      const world = runWith(ALL, { seed: 5, invulnerable: false });
      const twin = runWith(ALL, { seed: 5, invulnerable: false });
      const bot = new RunBot(world);
      let phantoms = 0;
      for (let n = 0; n < 60 * 120 && !world.run!.ended; n++) {
        const input = inputOf(bot, world, SLOT_NAMES);
        step(world, input);
        step(twin, structuredClone(input));
        phantoms = Math.max(phantoms, ...world.enemyBullets.phantom.subarray(0, 50));
      }
      expect(phantoms).toBeGreaterThan(0);
      expect(world.tally.echoes).toBeGreaterThan(0);
      expect(stateOf(twin)).toEqual(stateOf(world));
    },
    TIMEOUT,
  );

  it(
    'plays on from a save exactly as it would have, phantoms and all',
    () => {
      const world = runWith(ALL, { seed: 5 });
      playOn(world, ALL, 60 * 60);
      // A fight may be under way: it takes the bot to finish it, as standing still never would.
      const finisher = new RunBot(world);
      while (!isCalm(world)) step(world, inputOf(finisher, world, SLOT_NAMES));
      const saved = JSON.parse(JSON.stringify(takeSnapshot(world)!)) as RunSnapshot;
      const { tuning } = world;
      const again = resumeRun({ tuning, content: world.content, invulnerable: true }, saved);
      expect(again.phantomRng.state).toBe(world.phantomRng.state);
      const began = world.phantomRng.state;
      const bot = new RunBot(world);
      for (let n = 0; n < 60 * 60; n++) {
        const input = inputOf(bot, world, SLOT_NAMES);
        step(world, input);
        step(again, structuredClone(input));
      }
      expect(world.phantomRng.state).not.toBe(began);
      expect(stateOf(again)).toEqual(stateOf(world));
    },
    TIMEOUT,
  );
});

describe('a build with no exposure', () => {
  it(
    'never draws for phantoms, and plays the same whatever their rules say',
    () => {
      const most = (tuning: Tuning): void => {
        Object.assign(tuning.phantoms, { chancePerPoint: 0.5, mostChance: 1, turnDeg: 45 });
      };
      const world = runWith({}, { seed: 3, invulnerable: false });
      const twin = runWith({}, { seed: 3, invulnerable: false, tune: most });
      // Nothing but bosses and bays leaves parts, so nothing Veil-touched is fitted this early.
      for (const one of [world, twin]) setLoot(one, 0);
      const began = world.phantomRng.state;
      const bot = new RunBot(world);
      for (let n = 0; n < 60 * 90 && !world.run!.ended; n++) {
        const input = inputOf(bot, world, []);
        step(world, input);
        step(twin, structuredClone(input));
        expect(statsOf(world).exposure).toBe(0);
      }
      expect(world.tally.enemyVolleys).toBeGreaterThan(20);
      expect([world.phantomRng.state, twin.phantomRng.state]).toEqual([began, began]);
      expect(stateOf(twin)).toEqual(stateOf(world));
    },
    TIMEOUT,
  );
});
