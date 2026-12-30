import { describe, expect, it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import { loadBuiltInContent } from '../../src/data/content';
import { DEFAULT_BUILD_ID, putPart, type SlotName } from '../../src/sim/build';
import { upgradedId } from '../../src/sim/madeParts';
import { visit } from '../../src/sim/run';
import { resumeRun, takeSnapshot, type RunSnapshot } from '../../src/sim/snapshot';
import { createWorld, step, type World } from '../../src/sim/world';
import { checkSound, inputOf } from './oddPlay';
import { RunBot } from './runBot';
import { setLoot } from './runWorlds';

/**
 * Every upgrade and every strange part that is shipped, each on the starting
 * mech, in a hard fight and a boss's. It says nothing of how it plays: that
 * is for a test of its own. It is that none breaks the world or the save, and
 * a new one is tested here as soon as it is in the files.
 */

const content = loadBuiltInContent();
const upgraded = [...content.upgrades.values()].map(({ id, part }) => upgradedId(part, id));
const strange = [...content.parts.values()].filter((part) => part.strange).map(({ id }) => id);

/** The slot to try a part in. An arm goes beside the starting gun, so a shield is not alone. */
const slotOf = (id: string): SlotName => {
  const { slot } = content.parts.get(id)!;
  return slot === 'arm' ? 'rightArm' : slot;
};

function runWith(id: string): World {
  const options = { tuning: defaultTuning(), content: loadBuiltInContent() };
  const build = { ...options.content.builds.get(DEFAULT_BUILD_ID)!.slots };
  putPart(build, slotOf(id), id);
  const world = createWorld({ ...options, seed: 11, mode: 'run', invulnerable: true, build });
  setLoot(world, 0);
  return world;
}

/** Plays on for this many seconds, or until the fight is won. */
function play(world: World, seconds: number): void {
  const bot = new RunBot(world);
  for (let k = 0; k < 60 * seconds && world.run!.phase !== 'cleared'; k++) {
    step(world, inputOf(bot, world));
    checkSound(world);
  }
}

describe.each([...upgraded, ...strange])('%s', (id) => {
  it('is won with, against a room and a boss, and is saved after', () => {
    const world = runWith(id);
    visit(world, 1, 'fight', 2);
    play(world, 120);
    expect(world.run!.phase).toBe('cleared');
    visit(world, 0, 'boss');
    play(world, 240);
    expect(world.tally.bossFalls).toBe(1);
    const bot = new RunBot(world);
    while (!takeSnapshot(world)) step(world, inputOf(bot, world));
    const saved = JSON.parse(JSON.stringify(takeSnapshot(world))) as RunSnapshot;
    const again = resumeRun({ tuning: defaultTuning(), content, invulnerable: true }, saved);
    expect(again.player.build[slotOf(id)]).toBe(id);
    expect(JSON.stringify(again.player)).toBe(JSON.stringify(world.player));
  }, 120_000);
});
