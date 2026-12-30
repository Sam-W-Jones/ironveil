import { describe, expect, it } from 'vitest';
import { tuning } from '../../src/config/tuning';
import { loadBuiltInContent } from '../../src/data/content';
import { NO_INPUT, type PlayerInput } from '../../src/sim/player';
import { queryBulletGrid } from '../../src/sim/grid';
import { isDown } from '../../src/sim/armour';
import {
  createWorld,
  isPlayerInvulnerable,
  rebuildArena,
  step,
  type World,
} from '../../src/sim/world';
import { fitsIn } from './playerRoom';
import { makeWorld } from './worlds';

const content = loadBuiltInContent();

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

/**
 * A scripted player for 600 steps: it walks each of the eight directions in
 * turn, starting up into the middle block, while its aim circles the room.
 * It presses dash every 40 steps, so some presses land during the cooldown.
 * It holds the trigger for 220 steps out of every 300, long enough to
 * overheat the gun once (at step 180) and let go during the lockout.
 */
function scriptedInput(i: number): PlayerInput {
  const heading = (6 + Math.floor(i / 50)) % 8;
  const turn = i / 100;
  return {
    moveX: Math.round(Math.cos((heading * Math.PI) / 4)),
    moveY: Math.round(Math.sin((heading * Math.PI) / 4)),
    aimAt: { x: 640 + 500 * Math.cos(turn), y: 360 + 300 * Math.sin(turn) },
    dash: i % 40 === 20,
    fire: i % 300 < 220,
    ability: false,
    interact: false,
    pickSlot: null,
    slotStep: 0,
    browse: 0,
    remove: false,
    strip: false,
    upgrade: null,
    confirm: false,
    leave: false,
  };
}

function run(world: World, input: (i: number) => PlayerInput, steps = 600): World {
  for (let i = 0; i < steps; i++) step(world, input(i));
  return world;
}

describe('determinism', () => {
  // Grows with every system Phase 1 adds: the same seed and the same inputs
  // must give the same world after 600 steps (handover, required tests).
  it('gives the same world after 600 steps for the same seed and inputs', () => {
    const a = makeWorld(42);
    const b = makeWorld(42);
    // Stepping the two worlds in turn would expose any state shared between them.
    let enemyShots = 0;
    for (let i = 0; i < 600; i++) {
      step(a, scriptedInput(i));
      step(b, scriptedInput(i));
      enemyShots = Math.max(enemyShots, a.enemyBullets.count);
    }
    expect(a.tick).toBe(600);
    expect(a.player).not.toEqual(makeWorld(42).player);
    // The room's enemies came and fired, so the replay covers them too.
    expect(enemyShots).toBeGreaterThan(0);
    expect(a).toEqual(b);
  });

  it('gives a different world for a different seed', () => {
    expect(run(makeWorld(1), scriptedInput)).not.toEqual(run(makeWorld(2), scriptedInput));
  });

  it('gives a different world for different inputs', () => {
    expect(run(makeWorld(1), scriptedInput)).not.toEqual(run(makeWorld(1), () => NO_INPUT));
  });
});

describe('the player', () => {
  it('starts at the start point in the room data', () => {
    const { player } = makeWorld(1, 0);
    expect([player.x, player.y]).toEqual([content.room.playerStart.x, content.room.playerStart.y]);
  });

  it('never leaves the floor or enters cover while walking the script', () => {
    const world = makeWorld(7, 0);
    const r = world.tuning.player.bodyRadius;
    let touchedCover = false;
    let touchedWall = false;
    for (let i = 0; i < 600; i++) {
      step(world, scriptedInput(i));
      const { x, y } = world.player;
      const { floor, cover } = world.arena;
      expect(x).toBeGreaterThanOrEqual(floor.x + r);
      expect(x).toBeLessThanOrEqual(floor.x + floor.w - r);
      expect(y).toBeGreaterThanOrEqual(floor.y + r);
      expect(y).toBeLessThanOrEqual(floor.y + floor.h - r);
      touchedWall ||= [x - floor.x, floor.x + floor.w - x, y - floor.y, floor.y + floor.h - y].some(
        (gap) => gap < r + 1e-6,
      );
      for (const b of cover) {
        const dx = x - Math.min(Math.max(x, b.x), b.x + b.w);
        const dy = y - Math.min(Math.max(y, b.y), b.y + b.h);
        expect(Math.hypot(dx, dy)).toBeGreaterThan(r - 1e-6);
        touchedCover ||= Math.hypot(dx, dy) < r + 1e-6;
      }
    }
    // The script must really push into both, or this test proves nothing.
    expect(touchedCover).toBe(true);
    expect(touchedWall).toBe(true);
  });
});

describe('stress mode', () => {
  const stressed = (seed: number, stress = 300): World =>
    createWorld({ seed, tuning: structuredClone(tuning), content, stress });

  it('keeps N enemy bullets flying, clear of walls and cover, replacing those that hit', () => {
    const world = stressed(3);
    const radius = world.tuning.stress.radius;
    let replaced = false;
    for (let i = 0; i < 300; i++) {
      step(world, scriptedInput(i));
      const bullets = world.enemyBullets;
      expect(bullets.count).toBe(300);
      for (let b = 0; b < bullets.count; b++) {
        expect(fitsIn(world.arena, { x: bullets.x[b], y: bullets.y[b] }, radius)).toBe(true);
        // Only a bullet added this step has not moved yet.
        replaced ||=
          i > 0 && bullets.x[b] === bullets.prevX[b] && bullets.y[b] === bullets.prevY[b];
      }
    }
    expect(replaced).toBe(true);
  });

  it('protects the player, which is open to hits without it', () => {
    expect(isPlayerInvulnerable(stressed(1))).toBe(true);
    expect(isPlayerInvulnerable(makeWorld(1))).toBe(false);
  });

  it('runs the same for the same seed and inputs', () => {
    expect(run(stressed(42), scriptedInput, 300)).toEqual(run(stressed(42), scriptedInput, 300));
    expect(run(stressed(42), scriptedInput, 300)).not.toEqual(
      run(stressed(43), scriptedInput, 300),
    );
  });

  it('replays hits and room resets exactly when the player can be hit', () => {
    // 1000 bullets land hits often enough for the mech to go down and come back.
    const open = () =>
      createWorld({
        seed: 42,
        tuning: structuredClone(tuning),
        content,
        stress: 1000,
        invulnerable: false,
      });
    const a = open();
    const b = open();
    let resets = 0;
    for (let i = 0; i < 600; i++) {
      const wasDown = isDown(a.player.armour);
      step(a, scriptedInput(i));
      step(b, scriptedInput(i));
      if (wasDown && !isDown(a.player.armour)) resets += 1;
    }
    expect(resets).toBeGreaterThan(0);
    expect(a).toEqual(b);
  });

  it('leaves the grid holding every enemy bullet after each step', () => {
    const world = stressed(4);
    const out = new Int32Array(world.enemyBullets.capacity);
    for (let i = 0; i < 60; i++) {
      step(world, NO_INPUT);
      const { width, height } = world.arena;
      const everywhere = Math.hypot(width, height);
      expect(queryBulletGrid(world.enemyGrid, world.enemyBullets, 0, 0, everywhere, out)).toBe(
        world.enemyBullets.count,
      );
    }
  });

  it('stays off when no count is given', () => {
    const world = run(makeWorld(5, 0), scriptedInput, 120);
    expect(world.enemyBullets.count).toBe(0);
  });
});

describe('rebuildArena and the grid', () => {
  it('gives a room made bigger a grid that covers it', () => {
    const world = createWorld({
      seed: 1,
      tuning: structuredClone(tuning),
      content: loadBuiltInContent(),
    });
    world.content.room.width = 3000;
    rebuildArena(world);
    const grid = world.enemyGrid;
    expect(grid.cols * grid.cellSize).toBeGreaterThanOrEqual(3000);
  });
});
