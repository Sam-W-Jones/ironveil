import { describe, expect, it } from 'vitest';
import { tuning } from '../../src/config/tuning';
import { loadBuiltInContent } from '../../src/data/content';
import { createWorld, rebuildArena, step, type World } from '../../src/sim/world';

const content = loadBuiltInContent();
const makeWorld = (seed: number): World =>
  createWorld({ seed, tuning: structuredClone(tuning), content });

describe('createWorld', () => {
  it('builds four walls around the room and copies its cover', () => {
    const { arena } = makeWorld(1);
    const t = content.room.wallThickness;
    expect(arena.walls).toEqual([
      { x: 0, y: 0, w: 1280, h: t },
      { x: 0, y: 720 - t, w: 1280, h: t },
      { x: 0, y: t, w: t, h: 720 - 2 * t },
      { x: 1280 - t, y: t, w: t, h: 720 - 2 * t },
    ]);
    expect(arena.cover).toEqual(content.room.cover);
    expect(arena.cover[0]).not.toBe(content.room.cover[0]);
  });
});

describe('rebuildArena', () => {
  it('picks up room edits made after the world was built', () => {
    const world = createWorld({
      seed: 1,
      tuning: structuredClone(tuning),
      content: loadBuiltInContent(),
    });
    const before = world.arena;
    world.content.room.cover[2]!.x = 560;
    expect(world.arena.cover[2]!.x).toBe(608);

    rebuildArena(world);
    expect(world.arena).not.toBe(before);
    expect(world.arena.cover[2]!.x).toBe(560);
  });
});

describe('determinism', () => {
  // Grows with every system Phase 1 adds: the same seed and the same inputs
  // must give the same world after 600 steps (handover, required tests).
  it('gives the same world after 600 steps for the same seed', () => {
    const a = makeWorld(42);
    const b = makeWorld(42);
    // Stepping the two worlds in turn would expose any state shared between them.
    for (let i = 0; i < 600; i++) {
      step(a);
      step(b);
    }
    expect(a.tick).toBe(600);
    expect(a).toEqual(b);
  });

  it('gives a different world for a different seed', () => {
    const a = makeWorld(1);
    const b = makeWorld(2);
    for (let i = 0; i < 600; i++) {
      step(a);
      step(b);
    }
    expect(a).not.toEqual(b);
  });
});
