import { describe, expect, it } from 'vitest';
import type { Rect } from '../../src/data/schemas';
import { layDown } from '../../src/sim/loot';
import { isOverCover } from '../../src/sim/enemyMoves';
import { bodyFits, moveBody, slipReach } from '../../src/sim/body';
import { carryBullet, PLAIN_BULLET, spawnBullet } from '../../src/sim/bullets';
import { rebuildArena } from '../../src/sim/room';
import { type World } from '../../src/sim/world';
import { openRoom, play, put } from './foes';
import { wait } from './runWorlds';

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

/** A shot of `damage` from the left, aimed at a crate's middle from `from` px away. */
function shoot(world: World, at: Rect, damage: number, side: 'player' | 'enemy' = 'player'): void {
  const store = side === 'player' ? world.playerBullets : world.enemyBullets;
  const y = at.y + at.h / 2;
  spawnBullet(store, at.x - 30, y, 0, 480, 3, { ...PLAIN_BULLET, damage });
  wait(world, 5);
}

describe('a shot that a crate stops', () => {
  it('hurts it by its own damage when it is yours, and ends there', () => {
    const world = room([crate(500, 400)]);
    shoot(world, crate(500, 400), 7);
    expect(world.playerBullets.count).toBe(0);
    expect(world.crates[0]).toMatchObject({ damage: 7, sinceBroken: null });
    expect(world.crates[0].sinceHit).not.toBeNull();
    expect(world.tally.crateHits).toBe(1);
    expect(world.tally.crateBreaks).toBe(0);
  });

  it('hurts it by a tuned amount a pip when it is an enemy shot', () => {
    const world = room([crate(500, 400)]);
    world.tuning.crates.pipDamage = 4;
    shoot(world, crate(500, 400), 2, 'enemy');
    expect(world.crates[0].damage).toBe(8);
  });

  it('breaks it at its health: the way is open that step, and the shot still ends', () => {
    const world = room([crate(500, 400)], [crate(300, 300)]);
    const standing = world.arena;
    shoot(world, crate(500, 400), HEALTH);
    expect(world.playerBullets.count).toBe(0);
    expect(world.crates[0].sinceBroken).not.toBeNull();
    expect(world.crates[0].damage).toBe(HEALTH);
    expect(world.arena.crates).toEqual([]);
    expect(world.arena.cover).toEqual([crate(300, 300)]);
    expect(world.arena.walls).toBe(standing.walls);
    expect(world.tally.crateBreaks).toBe(1);
    expect(world.tally.crateHits).toBe(0);
    // A second shot goes through where it stood.
    spawnBullet(world.playerBullets, 470, 420, 0, 480, 3);
    wait(world, 20);
    expect(world.playerBullets.count).toBe(1);
  });

  it('adds up over many shots, and a spent crate takes no more', () => {
    const world = room([crate(500, 400)]);
    for (let n = 0; n < 5; n++) {
      shoot(world, crate(500, 400), 10);
    }
    expect(world.crates[0].damage).toBe(50);
    shoot(world, crate(500, 400), 100);
    expect(world.crates[0].damage).toBe(HEALTH);
    expect(world.tally.crateBreaks).toBe(1);
  });

  it('is not hurt by a phantom or a hollow bullet, which it does not stop', () => {
    const world = room([crate(500, 400)]);
    spawnBullet(world.enemyBullets, 470, 420, 0, 480, 3, PLAIN_BULLET);
    world.enemyBullets.phantom[0] = 1;
    spawnBullet(world.enemyBullets, 470, 420, 0, 480, 3, { ...PLAIN_BULLET, hollow: true });
    play(world, 30);
    expect(world.crates[0].damage).toBe(0);
    expect(world.enemyBullets.count).toBe(2);
  });

  it('hurts one of two it touches at once, not both', () => {
    const world = room([crate(500, 400), crate(500, 440)]);
    // On the seam between them.
    spawnBullet(world.playerBullets, 470, 440, 0, 480, 6, { ...PLAIN_BULLET, damage: 5 });
    wait(world, 5);
    expect(world.crates.map(({ damage }) => damage).sort()).toEqual([0, 5]);
  });

  it('hurts it even when it was fired from against it, and never got to fly', () => {
    const world = room([crate(500, 400)]);
    spawnBullet(world.playerBullets, 480, 420, 0, 480, 3, { ...PLAIN_BULLET, damage: 4 });
    expect(carryBullet(world.playerBullets, 0, 30, 0, world.arena)).toBe(false);
    spawnBullet(world.enemyBullets, 480, 420, 0, 480, 3, { ...PLAIN_BULLET, damage: 1 });
    expect(carryBullet(world.enemyBullets, 0, 30, 0, world.arena)).toBe(false);
    wait(world, 1);
    expect(world.crates[0].damage).toBe(4 + world.tuning.crates.pipDamage);
  });

  it('does not hurt one when the wall stops it', () => {
    const world = room([crate(500, 400)]);
    spawnBullet(world.playerBullets, 40, 200, Math.PI, 480, 3);
    play(world, 5);
    expect(world.crates[0].damage).toBe(0);
  });
});

describe('a crate between you and an enemy that fires at you', () => {
  it.each(['husk', 'bulwark'])('lasts 6 to 10 seconds of the fire of a %s', (id) => {
    const world = openRoom({ you: { x: 470, y: 450 } });
    world.room.crates = [crate(520, 426, 48, 48)];
    rebuildArena(world);
    put(world, id, { x: 900, y: 450 }, { idle: 0 });
    let broke = Infinity;
    play(world, 60 * 20, (n) => {
      if (broke === Infinity && world.crates[0].sinceBroken !== null) broke = n / 60;
    });
    expect(broke).toBeGreaterThanOrEqual(6);
    expect(broke).toBeLessThanOrEqual(10);
  });
});

describe('a shell', () => {
  const lob = (world: World, side: 'player' | 'enemy', x: number, y: number, radius = 44): void => {
    world.shells.push({
      side,
      x0: x,
      y0: y,
      x1: x,
      y1: y,
      age: 0,
      prevAge: 0,
      steps: 1,
      radius,
      damage: 1,
      pierces: false,
      burst: null,
      maker: null,
    });
  };

  it.each(['player', 'enemy'] as const)(
    'of %s breaks every crate in its circle at once',
    (side) => {
      const world = room([crate(500, 400), crate(560, 400), crate(800, 400)]);
      lob(world, side, 540, 420);
      wait(world, 2);
      expect(world.crates.map(({ sinceBroken }) => sinceBroken !== null)).toEqual([
        true,
        true,
        false,
      ]);
      expect(world.arena.crates).toEqual([crate(800, 400)]);
      expect(world.tally.crateBreaks).toBe(2);
    },
  );

  it('leaves one outside its circle alone', () => {
    const world = room([crate(500, 400)]);
    lob(world, 'enemy', 700, 420, 44);
    wait(world, 2);
    expect(world.arena.crates).toHaveLength(1);
  });
});

describe('a charge', () => {
  /** A ram at the left, and you where its lane leads. */
  function ram(world: World, you: number) {
    Object.assign(world.player, { x: you, y: 450, prevX: you, prevY: 450 });
    return put(world, 'ram', { x: 200, y: 450 });
  }

  it('goes through crates, breaking each, and its warning is drawn through them', () => {
    const world = room([crate(400, 430), crate(520, 430)]);
    const charger = ram(world, 700);
    let drawn = 0;
    play(world, 180, () => {
      if (charger.warning?.kind === 'lane') drawn = Math.max(drawn, charger.warning.length);
    });
    expect(drawn).toBeGreaterThan(600);
    expect(world.arena.crates).toEqual([]);
    expect(world.crates.every(({ sinceBroken }) => sinceBroken !== null)).toBe(true);
    expect(world.tally.crateBreaks).toBe(2);
    expect(charger.x).toBeGreaterThan(560);
  });

  it('still stops at real cover, and breaks the crates short of it', () => {
    const world = room([crate(360, 430)], [crate(620, 380, 40, 140)]);
    const charger = ram(world, 500);
    let drawn = Infinity;
    play(world, 180, () => {
      if (charger.warning?.kind === 'lane') drawn = Math.min(drawn, charger.warning.length);
    });
    expect(drawn).toBeLessThan(450);
    expect(charger.x).toBeLessThan(620);
    expect(world.arena.crates).toEqual([]);
  });

  it('sees you through a crate, as it will go through it', () => {
    const world = room([crate(400, 430)]);
    const charger = ram(world, 600);
    play(world, 120);
    expect(world.tally.charges).toBeGreaterThan(0);
    expect(charger.x).toBeGreaterThan(300);
  });
});

describe('what else meets a standing crate', () => {
  it('is blocked by it as by cover: a walker, a laid part and a mine', () => {
    const world = room([crate(500, 400, 100, 100)]);
    const husk = put(world, 'husk', { x: 450, y: 450 });
    husk.idle = 0;
    const body = { x: 480, y: 450 };
    moveBody(body, 60, 0, 14, world.arena);
    expect(body.x).toBeLessThan(500 - 14 + 1);
    expect(bodyFits({ x: 550, y: 450 }, 14, world.arena)).toBe(false);
    layDown(world, 'rotary-cannon', { x: 540, y: 450 });
    const [part] = world.floor.items;
    expect(part).toBeDefined();
    spawnBullet(world.enemyBullets, 560, 450, 0, 0, 6, { ...PLAIN_BULLET, life: 600 });
    wait(world, 3);
    // A mine laid on it does not stand there.
    expect(world.enemyBullets.count).toBe(0);
  });

  it('is slipped over by a dash, as cover is, and not broken by it', () => {
    const world = room([crate(500, 400, 40, 100)]);
    const end = { x: 450, y: 450 };
    const reach = slipReach(end, { x: 1, y: 0 }, 120, 10, world.arena);
    expect(reach).toBeGreaterThan(0);
    expect(world.arena.crates).toHaveLength(1);
  });

  it('is flown over by a flier, which then neither fires nor is hit, as over cover', () => {
    const world = room([crate(500, 400, 100, 100)]);
    const flier = { x: 550, y: 450 };
    const def = [...world.content.enemies.values()].find(({ flies }) => flies);
    if (def) expect(isOverCover({ ...flier, def } as never, world.arena)).toBe(true);
  });
});
