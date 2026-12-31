import { describe, expect, it } from 'vitest';
import type { Rect } from '../../src/data/schemas';
import { withoutCrate } from '../../src/sim/arena';
import { createFlow, wayTo } from '../../src/sim/flow';
import { isLocked } from '../../src/sim/doors';
import { OPPOSITE, SIDES } from '../../src/sim/map';
import { bodyFits } from '../../src/sim/body';
import { PLAIN_BULLET, spawnBullet } from '../../src/sim/bullets';
import { NO_INPUT } from '../../src/sim/player';
import { rebuildArena } from '../../src/sim/room';
import { isCalm, resumeRun, takeSnapshot } from '../../src/sim/snapshot';
import { step, type World } from '../../src/sim/world';
import { openRoom, play, put } from './foes';
import { arrive, leaveBy, makeRun, wait, waive } from './runWorlds';

/** Crates that break (plan, Phase 9): what shots, shells and charges do to them, and what a run remembers. */

const crate = (x: number, y: number, w = 40, h = 40): Rect => ({ x, y, w, h });

/** A quiet 1200 × 900 room with these crates, and `cover` beside them, and you out of the way. */
function room(crates: Rect[], cover: Rect[] = []): World {
  const world = openRoom({ cover, you: { x: 100, y: 100 } });
  world.room.crates = crates;
  rebuildArena(world);
  return world;
}

const HEALTH = 60;

/** A shot of `damage` at a crate, flown until it lands. */
function shoot(world: World, at: Rect, damage: number): void {
  spawnBullet(world.playerBullets, at.x - 30, at.y + at.h / 2, 0, 480, 3, {
    ...PLAIN_BULLET,
    damage,
  });
  wait(world, 5);
}

describe('the way round a crate', () => {
  /** A wall of cover with a crate in its one gap, you on the far side, and a husk on this side. */
  function gate() {
    const world = room(
      [crate(600, 380, 40, 140)],
      [crate(600, 24, 40, 356), crate(600, 520, 40, 356)],
    );
    Object.assign(world.player, { x: 900, y: 450, prevX: 900, prevY: 450 });
    const husk = put(world, 'husk', { x: 300, y: 450 });
    world.tuning.enemies.warmupMs = 0;
    // Their shots must not clear the way: only their feet may.
    world.tuning.crates.pipDamage = 0;
    return { world, husk };
  }

  it('is no way until it breaks, and then they use it at once', () => {
    const { world, husk } = gate();
    play(world, 400);
    expect(husk.x).toBeLessThan(600);
    world.crates[0].sinceBroken = 0;
    play(world, 1);
    expect(world.arena.crates).toEqual([]);
    const before = husk.x;
    play(world, 30);
    expect(husk.x).toBeGreaterThan(before + 20);
    play(world, 300);
    expect(husk.x).toBeGreaterThan(640);
  });

  it('is mended in the flow as a fresh one would be made', () => {
    const { world } = gate();
    const flow = createFlow();
    const goal = { x: 900, y: 450 };
    const from = { x: 300, y: 450 };
    const standing = world.arena;
    wayTo(flow, from, goal, 14, standing);
    wayTo(flow, from, goal, 22, standing);
    const open = withoutCrate(standing, standing.crates[0]);
    const fresh = createFlow();
    for (let y = 60; y < 850; y += 37) {
      for (let x = 60; x < 1150; x += 41) {
        for (const radius of [14, 22]) {
          expect(wayTo(flow, { x, y }, goal, radius, open)).toEqual(
            wayTo(fresh, { x, y }, goal, radius, open),
          );
        }
      }
    }
  });

  it.each([1, 2, 3, 4])('is gone round, never stood behind for good (layout %i)', (layout) => {
    const crates = [
      [crate(540, 400, 60, 100)],
      [crate(540, 300, 60, 100), crate(540, 500, 60, 100)],
      [crate(500, 400, 100, 100), crate(560, 330, 40, 70)],
      [crate(540, 200, 40, 500)],
    ][layout - 1];
    const world = room(crates);
    // Their shots must not clear the way: only their feet may.
    world.tuning.crates.pipDamage = 0;
    Object.assign(world.player, { x: 900, y: 450, prevX: 900, prevY: 450 });
    const walkers = ['husk', 'bulwark', 'husk', 'bulwark'].map((id, k) =>
      put(world, id, { x: 250, y: 380 + k * 40 }),
    );
    for (const enemy of walkers) enemy.idle = 0;
    play(world, 900);
    for (const enemy of walkers) {
      expect(enemy.x, enemy.def.id).toBeGreaterThan(540);
      expect(bodyFits(enemy, enemy.def.radius, world.arena)).toBe(true);
    }
  });

  it('leaves nothing inside what stands, when a crate goes with enemies about', () => {
    const world = room([crate(500, 400, 60, 60)]);
    for (let k = 0; k < 8; k++) put(world, 'husk', { x: 440 + (k % 2) * 130, y: 380 + k * 12 });
    world.crates[0].sinceBroken = 0;
    for (let n = 0; n < 60; n++) {
      step(world, NO_INPUT);
      for (const enemy of world.enemies) {
        expect(bodyFits(enemy, enemy.def.radius, world.arena)).toBe(true);
      }
    }
  });
});

describe('a run remembers its crates', () => {
  /** A run whose first room has a crate beside where you start. */
  function start(): { world: World; at: Rect } {
    const { world } = makeRun(3);
    const { playerStart: you, cover } = world.room;
    const at = crate(you.x + 140, you.y - 20);
    expect(cover.some((block) => overlap(block, at))).toBe(false);
    world.room.crates = [at];
    rebuildArena(world);
    return { world, at };
  }
  const overlap = (a: Rect, b: Rect): boolean =>
    a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

  it('keeps one broken when you leave and come back', () => {
    const { world, at } = start();
    shoot(world, at, HEALTH);
    expect(world.run!.rooms[0].crates).toEqual([{ index: 0, damage: HEALTH, broken: true }]);
    const side = SIDES.find((s) => world.run!.map.rooms[0].doors[s] !== undefined)!;
    leaveBy(world, side);
    expect(world.run!.roomId).not.toBe(0);
    // The way back is shut in a room with a fight in it.
    if (isLocked(world.run!)) waive(world);
    expect(world.crates).toEqual([]);
    const back = world.run!.map.rooms[world.run!.roomId].doors[OPPOSITE[side]];
    expect(back).toBe(0);
    leaveBy(world, OPPOSITE[side]);
    expect(world.run!.roomId).toBe(0);
    expect(world.arena.crates).toEqual([]);
    expect(world.crates).toEqual([]);
  });

  it('leaves nothing on the floor and nothing in the summary when one breaks', () => {
    const { world, at } = start();
    const before = JSON.stringify({ ...world.run!.stats, steps: 0 });
    shoot(world, at, HEALTH);
    expect(world.arena.crates).toEqual([]);
    expect(world.floor.items).toEqual([]);
    expect(JSON.stringify({ ...world.run!.stats, steps: 0 })).toBe(before);
    expect(world.tally.kills).toBe(0);
  });

  it('keeps the damage of one that is hurt and not broken', () => {
    const { world, at } = start();
    shoot(world, at, 25);
    const side = SIDES.find((s) => world.run!.map.rooms[0].doors[s] !== undefined)!;
    leaveBy(world, side);
    if (isLocked(world.run!)) waive(world);
    leaveBy(world, OPPOSITE[side]);
    expect(world.arena.crates).toHaveLength(1);
    expect(world.crates[0]).toMatchObject({ index: 0, damage: 25 });
  });

  it('is not saved while your own shots are in the air and a crate stands, for they might yet hit it', () => {
    const { world, at } = start();
    arrive(world);
    wait(world, 5);
    expect(isCalm(world)).toBe(true);
    spawnBullet(world.playerBullets, at.x - 200, at.y + 20, 0, 60, 3);
    expect(isCalm(world)).toBe(false);
    world.crates[0].sinceBroken = 0;
    expect(isCalm(world)).toBe(true);
  });

  it('goes on as it would have from a save made with one hurt', () => {
    const one = start();
    shoot(one.world, one.at, 25);
    arrive(one.world);
    wait(one.world, 5);
    expect(isCalm(one.world)).toBe(true);
    const snapshot = takeSnapshot(one.world)!;
    const two = resumeRun(
      { tuning: structuredClone(one.world.tuning), content: structuredClone(one.world.content) },
      JSON.parse(JSON.stringify(snapshot)),
    );
    expect(two.crates[0]).toMatchObject({ index: 0, damage: 25 });
    for (const world of [one.world, two]) {
      shoot(world, one.at, 20);
      wait(world, 3);
      shoot(world, one.at, 20);
      wait(world, 3);
    }
    expect(one.world.arena.crates).toEqual([]);
    expect(two.arena.crates).toEqual([]);
    expect(JSON.stringify(two.run!.rooms)).toBe(JSON.stringify(one.world.run!.rooms));
    expect(two.tally.crateBreaks).toBe(one.world.tally.crateBreaks);
  });
});
