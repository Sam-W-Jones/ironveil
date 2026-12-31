import { describe, expect, it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import { loadBuiltInContent, type Content } from '../../src/data/content';
import { PartDefSchema, type PartDef } from '../../src/data/schemas';
import { DEFAULT_BUILD_ID, type Build } from '../../src/sim/build';
import type { PlayerInput } from '../../src/sim/player';
import { visit } from '../../src/sim/run';
import { resumeRun, takeSnapshot, type RunSnapshot } from '../../src/sim/snapshot';
import { createWorld, step, type World } from '../../src/sim/world';
import { checkSound, inputOf } from './oddPlay';
import { RunBot } from './runBot';
import { setLoot } from './runWorlds';

/**
 * Every ability of the cores and legs at once, on one mech, in real fights, a
 * boss's and a save's: the shipped upgrades each have a test of their own. It
 * is that nothing together breaks the world.
 */

const TIMEOUT = 180_000;

const quirkCore = {
  id: 'odd-hot',
  tier: 'veil',
  exposure: 2,
  strange: true,
  quirk: {
    overheatBurst: { radius: 100, damage: 3, shove: 60 },
    heatDamage: 0.5,
    dashSpray: { patternId: 'dump-spray', shed: 0.5, minShare: 0.1 },
    snap: { above: 0.4, cooldownMs: 800, gapMs: 70 },
    stillAir: { below: 0.6, radius: 120, pace: 0.6 },
    shedPlate: { patternId: 'plate-throw' },
    rebuild: { kills: 4 },
    killDashes: true,
    wager: { perMiss: 0.1, most: 5 },
  },
};

const quirkLegs = {
  id: 'odd-tall',
  tier: 'veil',
  exposure: 2,
  strange: true,
  quirk: {
    planted: { settleMs: 300, rate: 2 },
    turntable: true,
    grinder: { maxRadius: 17, damage: 2, everyMs: 150 },
  },
  dash: {
    ...{ distance: 220, durationMs: 300, invulnMs: 300, cooldownMs: 600, charges: 2 },
    ...{ slips: true, aimed: { least: 40 }, skate: { heatPerSecond: 40, speedShare: 0.6 } },
    ...{ leaves: { what: 'smoke', radius: 70, ms: 2500 } },
    ...{ ram: { damage: 2, charges: 1, breaks: true }, land: { radius: 50, damage: 1, shove: 30 } },
  },
};

function odd(): Content {
  const content = loadBuiltInContent();
  for (const [from, fields] of [
    ['fission-core', quirkCore],
    ['quad-legs', quirkLegs],
    ['sprint-legs', { ...quirkLegs, id: 'odd-fast', quirk: { planted: quirkLegs.quirk.planted } }],
  ] as const) {
    const part = PartDefSchema.parse({ ...content.parts.get(from)!, ...fields });
    (content.parts as Map<string, PartDef>).set(part.id, part);
  }
  return content;
}

const MECHS: [string, Partial<Build>][] = [
  [
    'a hot frame on tall legs',
    { core: 'odd-hot', legs: 'odd-tall', leftArm: 'autocannon', rightArm: 'scattergun' },
  ],
  [
    'the same with a blade and a beam',
    { core: 'odd-hot', legs: 'odd-fast', leftArm: 'arc-blade', rightArm: 'beam-cutter' },
  ],
];

const settings = () => ({ tuning: defaultTuning(), content: odd() });

function runWith(parts: Partial<Build>, seed: number, level: number): World {
  const options = settings();
  const build = { ...options.content.builds.get(DEFAULT_BUILD_ID)!.slots, ...parts };
  const world = createWorld({ ...options, seed, mode: 'run', invulnerable: true, build, level });
  setLoot(world, 0);
  return world;
}

/** What the bot does, and holds dash in turns, which it never does by itself. */
const play = (bot: RunBot, world: World): PlayerInput => ({
  ...inputOf(bot, world),
  dashHeld: world.tick % 90 < 40,
});

describe.each(MECHS)('%s', (_, parts) => {
  it(
    'plays its rooms with every number a number',
    () => {
      const world = runWith(parts, 3, 5);
      const bot = new RunBot(world);
      for (let k = 0; k < 60 * 45 && !world.run!.ended; k++) {
        step(world, play(bot, world));
        checkSound(world);
        const { frame } = world.player;
        if (![frame.clean, frame.misses, frame.still].every(Number.isFinite))
          throw new Error('nan');
      }
      expect(world.tally.kills).toBeGreaterThan(8);
      expect(world.tally.rings + world.tally.blasts + world.tally.sprays).toBeGreaterThan(0);
    },
    TIMEOUT,
  );

  it(
    'fights a boss through to its end',
    () => {
      const world = runWith(parts, 2, 5);
      visit(world, 1, 'boss');
      const bot = new RunBot(world);
      for (let k = 0; k < 60 * 240 && world.tally.bossFalls === 0; k++) {
        step(world, play(bot, world));
        checkSound(world);
      }
      expect(world.tally.bossFalls).toBe(1);
    },
    TIMEOUT,
  );

  it(
    'is saved and taken up again without a difference',
    () => {
      const world = runWith(parts, 5, 0);
      const bot = new RunBot(world);
      for (let k = 0; k < 60 * 40; k++) step(world, play(bot, world));
      while (!takeSnapshot(world)) step(world, play(bot, world));
      const saved = JSON.parse(JSON.stringify(takeSnapshot(world))) as RunSnapshot;
      const again = resumeRun({ ...settings(), invulnerable: true }, saved);
      setLoot(again, 0);
      const inputs: PlayerInput[] = [];
      const next = new RunBot(world);
      for (let k = 0; k < 60 * 30; k++) {
        const input = structuredClone(play(next, world));
        inputs.push(input);
        step(world, input);
      }
      for (const input of inputs) step(again, input);
      const seen = ({ player, tally, enemies, rng }: World) =>
        JSON.stringify([player, tally, enemies.map(({ x, y, harm }) => [x, y, harm]), rng.state]);
      expect(seen(again)).toBe(seen(world));
    },
    TIMEOUT,
  );
});
