import { describe, expect, it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import { loadBuiltInContent, type Content } from '../../src/data/content';
import {
  PartDefSchema,
  PatternDefSchema,
  type PartDef,
  type PatternDef,
} from '../../src/data/schemas';
import { DEFAULT_BUILD_ID, type Build } from '../../src/sim/build';
import type { PlayerInput } from '../../src/sim/player';
import { visit } from '../../src/sim/run';
import { resumeRun, takeSnapshot, type RunSnapshot } from '../../src/sim/snapshot';
import { createWorld, step, type World } from '../../src/sim/world';
import { checkSound, inputOf } from './oddPlay';
import { RunBot } from './runBot';
import { setLoot } from './runWorlds';

/**
 * The abilities of Phase 12 all at once, in real fights: against crates, cover,
 * plates, wardens, elites, a pair, bosses, phantoms and a stillness. Nothing
 * here is balance. It is that nothing breaks.
 */

const TIMEOUT = 120_000;

const flight = {
  ...{ bulletsPerVolley: 3, spreadDeg: 30, speed: 500, volleys: 1, volleyIntervalMs: 0 },
  ...{ aim: 'fixed', bulletRadius: 4, damage: 3 },
};
const PATTERNS = [
  { ...flight, id: 'spark', bulletsPerVolley: 6, spreadDeg: 360, range: 120 },
  { ...flight, id: 'skipper', bounces: 3, returns: true, eats: 2, pierce: 2, burst: 'spark' },
  {
    ...flight,
    id: 'mine',
    hangMs: 400,
    lifeMs: 3000,
    burst: 'spark',
    burstOnHit: true,
    homing: 90,
  },
  { ...flight, id: 'far', begins: { at: 'wall' }, pierce: 5, hollow: true },
  { ...flight, id: 'halo', begins: { at: 'ring', radius: 70 }, endsAtAim: true, returns: true },
].map((def) =>
  PatternDefSchema.parse({ ...def, ...(def.id === 'skipper' && { burstOnHit: true }) }),
);

const base = { tier: 'veil', exposure: 3, strange: true };
const PARTS: [string, Record<string, unknown>][] = [
  [
    'autocannon',
    {
      ...{ id: 'odd-gun', patternId: 'skipper', every: { shots: 4, patternId: 'mine' } },
      ...{ kick: 8, ramp: { upMs: 1500, downMs: 400, rate: 2, walkShare: 0.7 }, onDash: 'fire' },
    },
  ],
  ['charge-lance', { id: 'odd-lance', patternId: 'far', onDash: 'ready', dashWide: 2, kick: 60 }],
  ['scattergun', { id: 'odd-halo', patternId: 'halo', every: { shots: 2, patternId: 'far' } }],
  ['fission-core', { id: 'odd-core', held: { share: 0.1, easeMs: 200 }, powerSupply: 30 }],
  ['fission-core', { id: 'four-core', takes: { head: 'arm' }, powerSupply: 40 }],
  [
    'sprint-legs',
    {
      id: 'odd-legs',
      dash: {
        ...{ distance: 160, durationMs: 200, invulnMs: 100, cooldownMs: 500, charges: 3 },
        ...{ land: { radius: 80, damage: 4, shove: 70 }, springs: 2 },
        ram: { damage: 6, charges: 1, breaks: true },
        leaves: { what: 'fire', radius: 22, ms: 2500, damage: 2, everyMs: 400 },
      },
    },
  ],
  [
    'biped-legs',
    {
      id: 'odd-ghost',
      dash: {
        ...{ distance: 150, durationMs: 180, invulnMs: 200, cooldownMs: 700 },
        ...{ slips: true, leaves: { what: 'decoy', ms: 1500 } },
      },
    },
  ],
  ['pulse', { id: 'odd-pulse', turns: true, cooldownMs: 1500 }],
];

/** The shipped content, and these parts. */
function odd(): Content {
  const content = loadBuiltInContent();
  for (const def of PATTERNS) (content.patterns as Map<string, PatternDef>).set(def.id, def);
  for (const [from, fields] of PARTS) {
    const part = PartDefSchema.parse({ ...content.parts.get(from)!, ...base, ...fields });
    (content.parts as Map<string, PartDef>).set(part.id, part);
  }
  return content;
}

const MECHS: [string, Partial<Build>][] = [
  [
    'a rammer that holds the room',
    {
      ...{ core: 'odd-core', legs: 'odd-legs', back: 'odd-pulse' },
      ...{ leftArm: 'odd-gun', rightArm: 'odd-lance' },
    },
  ],
  [
    'a painter with grinding barrels',
    {
      ...{ core: 'cold-core', legs: 'sprint-legs', back: 'pulse' },
      ...{ leftArm: 'missile-pod^painted', rightArm: 'rotary-cannon^grindstone' },
    },
  ],
  [
    'mines, and barrels that fire all round',
    {
      ...{ core: 'bastion-core', legs: 'biped-legs' },
      ...{ leftArm: 'siege-mortar^minelayer', rightArm: 'rotary-cannon^centrifuge' },
    },
  ],
  [
    'a drone sent out, and centrifuge',
    {
      ...{ core: 'skirmish-core', legs: 'hover-legs' },
      ...{ leftArm: 'spotter-drone^sentout', rightArm: 'rotary-cannon^centrifuge' },
    },
  ],
  [
    'a pair of drones, and flash load',
    {
      ...{ core: 'fission-core', legs: 'siege-legs' },
      ...{ leftArm: 'spotter-drone^pair', rightArm: 'scattergun^flashload' },
    },
  ],
  [
    'a ram behind a shield, with centrifuge',
    {
      ...{ core: 'overclocked-core', legs: 'quad-legs' },
      ...{ leftArm: 'bulwark-shield^ram', rightArm: 'rotary-cannon^centrifuge' },
    },
  ],
  [
    'a ghost with a stillness',
    {
      ...{ core: 'null-core', legs: 'odd-ghost', back: 'stillness', head: 'tracker' },
      ...{ leftArm: 'odd-halo', rightArm: 'odd-gun' },
    },
  ],
  [
    'a brawler with a hook, a weight and a rush',
    {
      ...{ core: 'four-core', legs: 'odd-legs', back: 'rush-pack^chain' },
      ...{ leftArm: 'grapple^tether', rightArm: 'odd-gun', head: 'wrecking-ball^weights' },
    },
  ],
];

const settings = () => ({ tuning: defaultTuning(), content: odd() });

function runWith(parts: Partial<Build>, seed: number, level: number): World {
  const options = settings();
  const { content } = options;
  const build = { ...content.builds.get(DEFAULT_BUILD_ID)!.slots, ...parts };
  const world = createWorld({ ...options, seed, mode: 'run', invulnerable: true, build, level });
  setLoot(world, 0);
  return world;
}

describe.each(MECHS)('%s', (_, parts) => {
  it(
    'plays its rooms with every number a number',
    () => {
      // Two runs, as how many of your bullets fly at once is much a matter of the seed.
      let most = 0;
      for (const seed of [3, 4]) {
        const world = runWith(parts, seed, 5);
        const bot = new RunBot(world);
        for (let k = 0; k < 60 * 60 * 3 && !world.run!.ended; k++) {
          step(world, inputOf(bot, world));
          checkSound(world);
          most = Math.max(most, world.playerBullets.count);
        }
        expect(world.tally.kills, `seed ${seed}`).toBeGreaterThan(15);
      }
      expect(most).toBeGreaterThan(20);
    },
    TIMEOUT,
  );

  it(
    'fights every boss through to its end',
    () => {
      for (const sector of [0, 1, 2]) {
        for (const seed of [1, 2]) {
          const world = runWith(parts, seed, 5);
          visit(world, sector, 'boss');
          const bot = new RunBot(world);
          for (let k = 0; k < 60 * 240 && world.tally.bossFalls === 0; k++) {
            step(world, inputOf(bot, world));
            checkSound(world);
          }
          expect(world.tally.bossFalls, `sector ${sector}, seed ${seed}`).toBe(1);
        }
      }
    },
    TIMEOUT,
  );

  it(
    'is saved and taken up again without a difference',
    () => {
      const world = runWith(parts, 5, 0);
      const bot = new RunBot(world);
      for (let k = 0; k < 60 * 60; k++) step(world, inputOf(bot, world));
      while (!takeSnapshot(world)) step(world, inputOf(bot, world));
      const saved = JSON.parse(JSON.stringify(takeSnapshot(world))) as RunSnapshot;
      const again = resumeRun({ ...settings(), invulnerable: true }, saved);
      setLoot(again, 0);
      const inputs: PlayerInput[] = [];
      const next = new RunBot(world);
      for (let k = 0; k < 60 * 45; k++) {
        const input = structuredClone(inputOf(next, world));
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
