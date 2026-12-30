import { expect } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import { parseContent } from '../../src/data/content';
import { dropPart, type Salvage } from '../../src/sim/salvage';
import { createWorld, type World } from '../../src/sim/world';
import { ModFiles } from './modFiles';
import { press } from './runWorlds';

/** Shared by the tests of scrap and upgrades: a room to use them in. */

/** A quiet room of a run, with two upgrades for the autocannon and one for the fission core, and this much scrap. */
export function quietRoom(scrap = 0): World {
  const files = new ModFiles();
  const plain = { name: 'Test', line: 'A test.' };
  files.upgrades.splice(
    0,
    files.upgrades.length,
    { ...plain, id: 'testa', part: 'autocannon', set: { fireRate: 3 } },
    { ...plain, id: 'testb', part: 'autocannon', pattern: { damage: 4 } },
    { ...plain, id: 'testc', part: 'fission-core', set: { pips: 4 } },
    { ...plain, id: 'testd', part: 'tracker', set: { powerDraw: 40 } },
  );
  const world = createWorld({
    ...{ seed: 5, tuning: defaultTuning(), content: parseContent(files.all()) },
    ...{ mode: 'run' as const, invulnerable: true },
  });
  world.run!.scrap = scrap;
  return world;
}

/** Puts a part on the floor and opens the bay on it. */
export function openOn(world: World, partId: string): Salvage {
  const item = dropPart(world.floor, partId, world.player, false, world.tuning.salvage);
  press(world, { interact: true });
  expect(world.refit?.salvageId).toBe(item.id);
  return item;
}
