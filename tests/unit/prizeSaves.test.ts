import { describe, expect, it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import { loadBuiltInContent } from '../../src/data/content';
import { fitSalvage, removePart } from '../../src/sim/refit';
import { isLocked } from '../../src/sim/doors';
import { OPPOSITE } from '../../src/sim/map';
import { resumeRun, takeSnapshot, type RunSnapshot } from '../../src/sim/snapshot';
import type { SlotName } from '../../src/sim/build';
import type { World } from '../../src/sim/world';
import { doorSides, goTo, leaveBy, makeRun, roomOf, setLoot, wait, waive, win } from './runWorlds';

/**
 * A prize is paid once, and what stands on the floor stays as it was whether
 * or not the run was saved and taken up again at that moment (Phase 8).
 */

/** What the browser's storage does to a snapshot. */
const stored = (snapshot: RunSnapshot): RunSnapshot =>
  JSON.parse(JSON.stringify(snapshot)) as RunSnapshot;

function resume(world: World): World {
  const loaded = resumeRun(
    { tuning: defaultTuning(), content: loadBuiltInContent(), invulnerable: true },
    stored(takeSnapshot(world)!),
  );
  setLoot(loaded, 0);
  return loaded;
}

const lying = (world: World) =>
  world.floor.items.map(({ partId, x, y, offer }) => [
    partId,
    Math.round(x),
    Math.round(y),
    !!offer,
  ]);

const slotOf = (world: World, id: number): SlotName => {
  const slot = world.content.parts.get(
    world.floor.items.find((item) => item.id === id)!.partId,
  )!.slot;
  return slot === 'arm' ? 'leftArm' : slot;
};

/** Leaves the room by a door and comes back by the same one. */
function away(world: World): void {
  const side = doorSides(world)[0]!;
  leaveBy(world, side);
  // The room beyond may have a fight, which would shut the way back.
  if (isLocked(world.run!)) waive(world);
  leaveBy(world, OPPOSITE[side]);
}

describe("an elite room's offers and a save", () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    it(`stay one or the other at every calm moment, seed ${seed}`, () => {
      const { world, run } = makeRun(seed);
      goTo(world, roomOf(run, 'elite')!);
      win(world);
      wait(world, 5);
      // Offers lying: a save changes nothing, nor does leaving and coming back.
      const saved = resume(world);
      expect(lying(saved)).toEqual(lying(world));
      away(saved);
      expect(lying(saved)).toEqual(lying(world));
      // One fitted, the other gone, in the saved world and the first alike.
      const first = world.floor.items[0]!;
      const slot = slotOf(world, first.id);
      for (const each of [world, saved]) {
        expect(fitSalvage(each, first.id, slot)).toBe(true);
        expect(each.floor.items.filter(({ offer }) => offer)).toHaveLength(0);
      }
      const fitted = resume(saved);
      expect(lying(fitted)).toEqual(lying(world));
      away(fitted);
      away(world);
      expect(lying(fitted)).toEqual(lying(world));
      expect(fitted.floor.items.filter(({ offer }) => offer)).toHaveLength(0);
      // Put down again, the part is loose and the offer is not back.
      for (const each of [world, fitted]) removePart(each, slot);
      const putDown = resume(fitted);
      expect(lying(putDown)).toEqual(lying(world));
      expect(putDown.floor.items.every(({ offer }) => !offer)).toBe(true);
      expect(putDown.player.build).toEqual(world.player.build);
    });
  }
});

describe('a prize is paid once', () => {
  it('not again for a save in the room, for leaving and coming back, or for the next fight', () => {
    for (const seed of [1, 2, 3, 4]) {
      const { world, run } = makeRun(seed);
      const room = run.map.rooms.find(({ kind }) => kind === 'fight')!;
      (room as { prize: string }).prize = 'cache';
      goTo(world, room.id);
      win(world);
      wait(world, 5);
      const paid = lying(world);
      expect(paid).toHaveLength(2);
      const saved = resume(world);
      away(saved);
      away(world);
      expect(lying(saved)).toEqual(paid);
      expect(lying(world)).toEqual(paid);
      expect(saved.run!.phase).toBe('cleared');
      wait(saved, 600);
      expect(lying(saved)).toEqual(paid);
    }
  });
});
