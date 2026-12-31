import { describe, expect, it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import { loadBuiltInContent } from '../../src/data/content';
import { DEFAULT_BUILD_ID, putPart, type Build } from '../../src/sim/build';
import { NO_INPUT, type PlayerInput } from '../../src/sim/player';
import { visit } from '../../src/sim/run';
import { resumeRun, takeSnapshot, type RunSnapshot } from '../../src/sim/snapshot';
import { createWorld, step, type World } from '../../src/sim/world';
import { checkSound, inputOf } from './oddPlay';
import { RunBot } from './runBot';
import { setLoot } from './runWorlds';

/**
 * A run with a strange part is the same run each time: from its seed and what
 * was pressed, step for step, and from a save made in the middle of what the
 * part does. The first five change what the simulation is, so they come first.
 */

const four = {
  leftArm: 'autocannon',
  rightArm: 'scattergun',
  head: 'missile-pod',
  back: 'arc-blade',
};
const three = { rightArm: 'razor-fins', head: 'stillness', back: 'pulse' };
const BUILDS: Record<string, Partial<Build>> = {
  'Open frame': { core: 'open-frame', ...four },
  'Unison frame': { core: 'unison-frame', ...three },
  'Held breath': { core: 'held-breath' },
  'Opposite number': { back: 'opposite-number' },
  Weightless: { legs: 'weightless' },
  'Lean core': { core: 'lean-core' },
  'Fold legs': { legs: 'fold-legs' },
  Orrery: { leftArm: 'orrery' },
  Homecoming: { leftArm: 'homecoming' },
  Sinkhole: { leftArm: 'sinkhole' },
  'Borrowed hand': { leftArm: 'borrowed-hand' },
  Intake: { head: 'intake' },
  Afterthought: { head: 'afterthought' },
  Exchange: { back: 'exchange' },
  // Together, as nothing says they may not be.
  'four strange arms': {
    ...{ core: 'open-frame', legs: 'weightless', leftArm: 'orrery', rightArm: 'homecoming' },
    ...{ head: 'sinkhole', back: 'borrowed-hand' },
  },
  'four that circle': {
    ...{ core: 'open-frame', legs: 'fold-legs', leftArm: 'orrery', rightArm: 'orrery' },
    ...{ head: 'orrery', back: 'orrery' },
  },
  'three across the room': {
    ...{ core: 'unison-frame', legs: 'fold-legs', leftArm: 'orrery', rightArm: 'opposite-number' },
    ...{ head: 'opposite-number', back: 'opposite-number' },
  },
  'three that change places': {
    ...{ core: 'unison-frame', legs: 'weightless', leftArm: 'borrowed-hand', rightArm: 'exchange' },
    ...{ head: 'exchange', back: 'opposite-number' },
  },
  'a held room': {
    ...{ core: 'held-breath', legs: 'weightless', leftArm: 'sinkhole', rightArm: 'homecoming' },
    ...{ head: 'intake', back: 'opposite-number' },
  },
  'near misses': {
    ...{ core: 'lean-core', legs: 'fold-legs', leftArm: 'orrery', rightArm: 'sinkhole' },
    ...{ head: 'afterthought', back: 'exchange' },
  },
  // And with the parts that go together, melee arms and upgrades.
  'blows by themselves, across the room': {
    ...{ leftArm: 'shock-maul^aftershock', rightArm: 'wrecking-ball^weights' },
    ...{ head: 'near-sight^followup', back: 'opposite-number' },
  },
  'four arms of other kinds': {
    ...{ core: 'open-frame', legs: 'quad-legs^leap', leftArm: 'bulwark-shield' },
    ...{ rightArm: 'pile-driver^counterweight', head: 'spotter-drone^pair' },
    ...{ back: 'missile-pod^painted' },
  },
  'three back parts for one arm': {
    ...{ core: 'unison-frame', leftArm: 'missile-pod^painted', rightArm: 'missile-rack^decoys' },
    ...{ head: 'opposite-number', back: 'drone-cradle' },
  },
  'a bank that fires both ways': {
    ...{ core: 'unison-frame', legs: 'quad-legs^turntable', leftArm: 'beam-cutter' },
    ...{ rightArm: 'capacitor-bank^split', head: 'opposite-number', back: 'cross-feed' },
  },
  'heat let out at once': {
    ...{ core: 'cold-core^coldsnap', leftArm: 'charge-lance', rightArm: 'arc-blade' },
    ...{ head: 'pyrometer^bloom', back: 'capacitor-bank^overcharge' },
  },
  'shells called down': {
    ...{
      legs: 'hover-legs^wake',
      leftArm: 'siege-mortar^cluster',
      rightArm: 'spotter-drone^sentout',
    },
    ...{ head: 'fire-director^relay', back: 'drone-cradle^expendable' },
  },
  'arms that carry you': {
    ...{ legs: 'sprint-legs^cuttingpass', leftArm: 'rip-saw^kickback', rightArm: 'grapple^tether' },
    ...{ head: 'near-sight^reflex', back: 'rush-pack^chain' },
  },
  'shots that come back': {
    ...{ legs: 'fold-legs', leftArm: 'echo-carbine', rightArm: 'homecoming' },
    ...{ head: 'tracker^returnpath', back: 'vector-jets^updraft' },
  },
};

const SECONDS = 25;

function runWith(parts: Partial<Build>, invulnerable: boolean): World {
  const options = { tuning: defaultTuning(), content: loadBuiltInContent() };
  const build = { ...options.content.builds.get(DEFAULT_BUILD_ID)!.slots };
  // The core first, as it says what the rest may hold.
  if (parts.core) putPart(build, 'core', parts.core);
  Object.assign(build, parts);
  if (parts.core === 'unison-frame' && !parts.leftArm) build.leftArm = 'autocannon';
  const world = createWorld({ ...options, seed: 23, mode: 'run', invulnerable, build });
  setLoot(world, 0);
  visit(world, 1, 'fight', 2);
  return world;
}

/** All of a world that the next step goes by, in one line. */
function stateOf(world: World): string {
  const { tick, rng, phantomRng, player, enemies, playerBullets, enemyBullets, sinks } = world;
  const bullets = [playerBullets, enemyBullets].map(({ count, x, y, vx, vy, damage, orbit }) =>
    [x, y, vx, vy, damage, orbit].map((column) => [...column.subarray(0, count)]),
  );
  const foes = enemies.map(({ id, x, y, harm, facing, age }) => [id, x, y, harm, facing, age]);
  return JSON.stringify([tick, rng.state, phantomRng.state, player, foes, bullets, sinks]);
}

/** Whether nothing is in the air that a save would leave out. */
const isEmpty = ({ playerBullets, shells, echoes, sinks, fires, decoys }: World): boolean =>
  playerBullets.count + shells.length + echoes.length + sinks.length === 0 &&
  fires.length + decoys.length === 0;

describe.each(Object.entries(BUILDS))('%s', (_, parts) => {
  it('is the same run again from its seed and its keys', () => {
    for (const invulnerable of [true, false]) {
      const world = runWith(parts, invulnerable);
      const bot = new RunBot(world);
      const keys: PlayerInput[] = [];
      const marks: string[] = [];
      for (let k = 0; k < 60 * SECONDS && !world.run!.ended; k++) {
        const input = inputOf(bot, world);
        keys.push(structuredClone(input));
        step(world, input);
        checkSound(world);
        if (k % 100 === 0) marks.push(stateOf(world));
      }
      marks.push(stateOf(world));
      const again = runWith(parts, invulnerable);
      const seen: string[] = [];
      keys.forEach((input, k) => {
        step(again, input);
        if (k % 100 === 0) seen.push(stateOf(again));
      });
      seen.push(stateOf(again));
      expect(seen).toEqual(marks);
      expect(world.tally.shots + world.tally.dashes).toBeGreaterThan(5);
    }
  }, 120_000);

  it('goes on from a save in the middle of it as if it had never been left', () => {
    const world = runWith(parts, true);
    const bot = new RunBot(world);
    while (world.run!.phase !== 'cleared' && world.tick < 60 * 240) {
      step(world, inputOf(bot, world));
    }
    // Everything it has at once, in the quiet after: the dash, Q and the trigger.
    const { x, y } = world.player;
    const busy = { ...NO_INPUT, moveX: 1, aimAt: { x: x + 200, y: y - 60 } };
    for (let k = 0; k < 14; k++) {
      step(world, { ...busy, fire: k < 4, dash: k === 5, ability: k === 6 });
    }
    for (let k = 0; k < 1200 && !(isEmpty(world) && takeSnapshot(world)); k++) {
      step(world, { ...busy, moveX: 0 });
    }
    const saved = JSON.parse(JSON.stringify(takeSnapshot(world))) as RunSnapshot;
    const options = { tuning: defaultTuning(), content: loadBuiltInContent(), invulnerable: true };
    const again = resumeRun(options, saved);
    expect(JSON.stringify(again.player)).toBe(JSON.stringify(world.player));
    for (let k = 0; k < 600; k++) {
      const input = {
        ...{ ...NO_INPUT, moveX: Math.sin(k / 40), moveY: Math.cos(k / 25) },
        ...{ aimAt: { x: 300 + k, y: 200 }, fire: k % 90 < 50, dash: k % 70 === 0 },
        ability: k % 100 === 0,
      };
      for (const each of [world, again]) step(each, input);
    }
    expect(stateOf(again)).toBe(stateOf(world));
  }, 120_000);
});
