import { describe, expect, it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import { parseContent } from '../../src/data/content';
import { worthRefit } from '../../src/sim/interact';
import type { PlayerInput } from '../../src/sim/player';
import { dropPart, placeOffer, type Salvage } from '../../src/sim/salvage';
import { resumeRun, takeSnapshot } from '../../src/sim/snapshot';
import { createWorld, statsOf, type World } from '../../src/sim/world';
import { scrapIn } from '../../src/sim/works';
import { ModFiles } from './modFiles';
import { press, wait } from './runWorlds';
import { makeWorld } from './worlds';

/** Stripping a part for scrap, and spending it on an upgrade (Phase 12). */

const tuning = defaultTuning();
const { scrap: rules } = tuning;

/** A quiet room of a run, with two upgrades for the autocannon and one for the fission core, and this much scrap. */
function quietRoom(scrap = 0): World {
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
function openOn(world: World, partId: string): Salvage {
  const item = dropPart(world.floor, partId, world.player, false, world.tuning.salvage);
  press(world, { interact: true });
  expect(world.refit?.salvageId).toBe(item.id);
  return item;
}

const twice = (world: World, keys: Partial<PlayerInput>): void => {
  press(world, keys);
  press(world, keys);
};

describe('stripping a part', () => {
  it('gives scrap by its tier, once you have pressed twice', () => {
    const world = quietRoom();
    for (const [id, worth] of [
      ['scattergun', rules.civil],
      ['pulse', rules.military],
      ['quad-legs', rules.prototype],
      ['null-core', rules.veil],
    ] as const) {
      const before = world.run!.scrap;
      openOn(world, id);
      press(world, { strip: true });
      expect(world.refit!.asked).toBe('strip');
      expect(world.run!.scrap).toBe(before);
      expect(world.floor.items).toHaveLength(1);
      press(world, { strip: true });
      expect(world.run!.scrap - before, id).toBe(worth);
      expect(world.floor.items).toHaveLength(0);
      expect(world.refit).toMatchObject({ asked: null, salvageId: null });
      press(world, { leave: true });
      wait(world, 60);
    }
    expect(world.tally.partsStripped).toBe(4);
  });

  it('is taken back by doing anything else, and not by waiting', () => {
    const world = quietRoom();
    openOn(world, 'scattergun');
    for (const other of [{ browse: 1 }, { slotStep: 1 }, { pickSlot: 'head' as const }]) {
      press(world, { pickSlot: 'leftArm' });
      while (world.refit!.salvageId === null) press(world, { browse: 1 });
      press(world, { strip: true });
      wait(world, 5);
      expect(world.refit!.asked).toBe('strip');
      press(world, other);
      expect(world.refit!.asked).toBeNull();
    }
    expect(world.floor.items).toHaveLength(1);
  });

  it('is not done to a part on the mech', () => {
    const world = quietRoom();
    press(world, { interact: true });
    expect(world.refit).toMatchObject({ salvageId: null });
    const build = { ...world.player.build };
    twice(world, { strip: true });
    expect(world.refit!.asked).toBeNull();
    expect(world.player.build).toEqual(build);
    expect(world.run!.scrap).toBe(0);
  });

  it('of an offer takes the others away', () => {
    const world = quietRoom();
    for (const id of ['scattergun', 'pulse', 'scanner']) placeOffer(world.floor, id, world.player);
    dropPart(world.floor, 'tracker', { x: 0, y: 0 }, false, world.tuning.salvage);
    press(world, { interact: true });
    twice(world, { strip: true });
    expect(world.floor.items.map(({ partId }) => partId)).toEqual(['tracker']);
  });

  it('gives back part of what an upgrade cost', () => {
    const { content } = quietRoom();
    const back = Math.floor(rules.upgradeCost * rules.backShare);
    expect(scrapIn(content.parts.get('autocannon^testa')!, tuning)).toBe(rules.military + back);
    expect(scrapIn(content.parts.get('autocannon')!, tuning)).toBe(rules.military);
  });
});

describe('an upgrade', () => {
  it('is made to the part you wear, in place, for its cost', () => {
    const world = quietRoom(rules.upgradeCost + 1);
    const { player } = world;
    player.armour.offline.leftArm = true;
    press(world, { interact: true });
    press(world, { pickSlot: 'leftArm' });
    expect(player.build.leftArm).toBe('autocannon');
    press(world, { upgrade: 1 });
    expect(world.refit!.asked).toBe(1);
    // The other one is asked for instead, not made.
    press(world, { upgrade: 0 });
    expect(world.refit!.asked).toBe(0);
    expect(player.build.leftArm).toBe('autocannon');
    press(world, { upgrade: 0 });
    expect(player.build.leftArm).toBe('autocannon^testa');
    expect(player.armour.offline.leftArm).toBe(true);
    expect(world.run).toMatchObject({ scrap: 1, stats: { upgrades: 1 } });
    expect(world.tally.partsUpgraded).toBe(1);
    player.armour.offline.leftArm = false;
    expect(statsOf(world).guns.leftArm!.fireRate).toBe(3);
  });

  it('is made to a part on the floor as well, which stays where it lies', () => {
    const world = quietRoom(rules.upgradeCost);
    const item = openOn(world, 'autocannon+cool');
    const { id, x, y } = item;
    twice(world, { upgrade: 1 });
    expect(world.floor.items).toEqual([
      { id, x, y, partId: 'autocannon+cool^testb', offline: false },
    ]);
  });

  it('is one to a part, and only for a part that has it', () => {
    const world = quietRoom(100);
    openOn(world, 'autocannon');
    twice(world, { upgrade: 0 });
    twice(world, { upgrade: 1 });
    twice(world, { upgrade: 0 });
    expect(world.floor.items[0]!.partId).toBe('autocannon^testa');
    press(world, { pickSlot: 'core' });
    twice(world, { upgrade: 1 });
    twice(world, { upgrade: -1 });
    expect(world.player.build.core).toBe('fission-core');
    expect(world.run!.stats.upgrades).toBe(1);
  });

  it('waits until you have the scrap, and is not made to a part that would then draw too much', () => {
    const world = quietRoom(rules.upgradeCost - 1);
    openOn(world, 'autocannon');
    twice(world, { upgrade: 0 });
    expect(world.floor.items[0]!.partId).toBe('autocannon');
    world.run!.scrap = 100;
    world.player.build.head = 'tracker';
    press(world, { pickSlot: 'head' });
    twice(world, { upgrade: 0 });
    expect(world.player.build.head).toBe('tracker');
    expect(world.run!.scrap).toBe(100);
  });

  it('is there to make in any quiet room, and worth a prompt once you can', () => {
    const world = quietRoom(rules.upgradeCost - 1);
    expect(worthRefit(world)).toBe(false);
    world.run!.scrap += 1;
    expect(worthRefit(world)).toBe(true);
    press(world, { interact: true });
    // The first slot with an upgrade to make.
    expect(world.refit).toMatchObject({ selected: 'core', salvageId: null });
    twice(world, { upgrade: 0 });
    expect(world.player.build.core).toBe('fission-core^testc');
    expect(statsOf(world).armour.pips).toBe(4);
  });

  it('is kept by a save, with the scrap', () => {
    const world = quietRoom(9);
    press(world, { interact: true });
    twice(world, { upgrade: 0 });
    press(world, { leave: true });
    wait(world, 60);
    const { content } = world;
    const again = resumeRun({ tuning: defaultTuning(), content }, takeSnapshot(world)!);
    expect(again.player.build.core).toBe('fission-core^testc');
    expect(again.run!.scrap).toBe(9 - rules.upgradeCost);
    expect(statsOf(again).armour.pips).toBe(4);
  });

  it('is not to be had in the sandbox, nor is scrap', () => {
    const world = makeWorld(1, 0);
    dropPart(world.floor, 'autocannon', world.player, false, world.tuning.salvage);
    press(world, { interact: true });
    expect(world.refit).not.toBeNull();
    twice(world, { strip: true });
    twice(world, { upgrade: 0 });
    expect(world.floor.items.map(({ partId }) => partId)).toEqual(['autocannon']);
  });
});
