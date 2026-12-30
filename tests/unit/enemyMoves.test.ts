import { describe, expect, it } from 'vitest';
import { loadBuiltInContent } from '../../src/data/content';
import type { MoveDef } from '../../src/data/schemas';
import type { Enemy } from '../../src/sim/enemies';
import { NO_INPUT as NO_MOVE } from '../../src/sim/player';
import { isOverCover } from '../../src/sim/enemyMoves';
import { rebuildArena } from '../../src/sim/room';
import { buildArena } from '../../src/sim/arena';
import { distance, openRoom, play, put } from './foes';
import { fitsIn, reach } from './playerRoom';

/** How each kind of enemy moves, and that none leaves the floor or stands in cover. */

/** Keeps an enemy from ever attacking, so only its feet matter. */
const NEVER = -1e9;
/** Long enough for a slow machine, in ms, for the tests that go through every room. */
const TIMEOUT = 30_000;

/** An enemy of a shipped type, given another way to move. */
function mover(world: ReturnType<typeof openRoom>, move: MoveDef, x: number, y: number): Enemy {
  const enemy = put(world, 'husk', { x, y }, { idle: NEVER });
  enemy.def.move = move;
  return enemy;
}

describe('an enemy that chases', () => {
  it('stops at its range in the open', () => {
    const world = openRoom();
    const enemy = mover(world, { kind: 'chase', range: 200 }, 100, 450);
    play(world, 400);
    expect(distance(enemy, world.player)).toBeCloseTo(200, 6);
  });

  it('comes closer than its range when cover hides you', () => {
    const world = openRoom({ cover: [{ x: 480, y: 350, w: 40, h: 200 }] });
    const enemy = mover(world, { kind: 'chase', range: 300 }, 380, 450);
    play(world, 300);
    expect(enemy.y < 350 || enemy.y > 550 || enemy.x > 520).toBe(true);
  });
});

describe('an enemy that orbits', () => {
  const orbit: MoveDef = { kind: 'orbit', range: 170, reverseMs: 2000 };

  it('comes to its distance and stays near it, going round', () => {
    const world = openRoom();
    const enemy = mover(world, orbit, 150, 450);
    // It turns back every 120 steps, so not in the 110 after these.
    play(world, 362);
    let turned = 0;
    let before = Math.atan2(enemy.y - 450, enemy.x - 600);
    play(world, 110, () => {
      expect(Math.abs(distance(enemy, world.player) - 170)).toBeLessThan(12);
      const now = Math.atan2(enemy.y - 450, enemy.x - 600);
      turned += Math.atan2(Math.sin(now - before), Math.cos(now - before));
      before = now;
    });
    expect(Math.abs(turned)).toBeGreaterThan(0.5);
  });

  it('turns back when its time is up, a whole group at once', () => {
    const world = openRoom();
    const group = [0, 1, 2].map((k) => mover(world, orbit, 420, 330 + 90 * k));
    for (const enemy of group) enemy.turn = 1;
    const way = (enemy: Enemy): number =>
      Math.sign(
        (enemy.x - 600) * (enemy.y - enemy.prevY) - (enemy.y - 450) * (enemy.x - enemy.prevX),
      );
    play(world, 100);
    const before = group.map(way);
    expect(new Set(before).size).toBe(1);
    play(world, 120);
    expect(group.map(way)).toEqual(before.map((side) => -side));
  });
});

describe('an enemy that keeps away', () => {
  const keep: MoveDef = { kind: 'keepAway', near: 250, far: 400, strafe: 0, seeksSight: true };

  it('backs off when you are near, follows when you are far, and rests between', () => {
    for (const [x, low, high] of [
      [500, 249, 260],
      [100, 390, 401],
      [280, 320, 320],
    ] as const) {
      const world = openRoom();
      const enemy = mover(world, keep, x, 450);
      play(world, 300);
      expect(distance(enemy, world.player), `from ${x}`).toBeGreaterThanOrEqual(low);
      expect(distance(enemy, world.player), `from ${x}`).toBeLessThanOrEqual(high);
    }
  });

  it('strafes round you at its share of its speed', () => {
    const world = openRoom();
    const enemy = mover(world, { ...keep, strafe: 0.5 }, 280, 450);
    play(world, 1);
    expect(distance(enemy, { x: enemy.prevX, y: enemy.prevY })).toBeCloseTo((90 / 60) * 0.5, 9);
  });

  it('runs along a wall, and stands its ground in a corner', () => {
    const world = openRoom({ you: { x: 300, y: 60 } });
    const enemy = mover(world, keep, 200, 60);
    play(world, 200);
    expect(distance(enemy, world.player)).toBeGreaterThan(240);
    Object.assign(world.player, { x: 150, y: 150 });
    Object.assign(enemy, { x: 45, y: 45 });
    play(world, 60);
    expect([enemy.x, enemy.y]).toEqual([45, 45]);
  });
});

describe('an enemy that lines up a charge', () => {
  it('waits between its two distances', () => {
    for (const x of [30, 480]) {
      const world = openRoom();
      const enemy = mover(world, { kind: 'charge', near: 160, far: 400 }, x + 20, 450);
      play(world, 300);
      expect(distance(enemy, world.player)).toBeGreaterThan(155);
      expect(distance(enemy, world.player)).toBeLessThan(405);
    }
  });
});

describe('an enemy that wanders', () => {
  it('covers ground, keeps on the floor, and is not always on its way to you', () => {
    const world = openRoom();
    const wander: MoveDef = { kind: 'wander', legMs: 1000, pull: 0.4, near: 100 };
    const enemy = mover(world, wander, 200, 200);
    let away = 0;
    let walked = 0;
    play(world, 1800, () => {
      const from = { x: enemy.prevX, y: enemy.prevY };
      walked += distance(enemy, from);
      if (distance(enemy, world.player) > distance(from, world.player)) away += 1;
      expect(fitsIn(world.arena, enemy, enemy.def.radius)).toBe(true);
    });
    expect(walked).toBeGreaterThan(1500);
    expect(away).toBeGreaterThan(200);
  });
});

describe('an enemy that stands', () => {
  it('never moves, whoever walks into it', () => {
    const world = openRoom();
    const sentry = put(world, 'sentry', { x: 400, y: 450 }, { idle: NEVER });
    mover(world, { kind: 'chase', range: 0 }, 330, 450);
    play(world, 200);
    expect([sentry.x, sentry.y]).toEqual([400, 450]);
  });
});

describe('a Warden', () => {
  it('stays behind the nearest enemy it can shield, on the far side from you', () => {
    const world = openRoom();
    const husk = put(world, 'husk', { x: 360, y: 450 }, { idle: NEVER });
    const warden = put(world, 'warden', { x: 900, y: 200 }, { idle: NEVER });
    play(world, 600);
    expect(distance(warden, world.player)).toBeGreaterThan(distance(husk, world.player));
    expect(distance(warden, husk)).toBeLessThan(warden.def.aura!.radius);
  });

  it('keeps away from you once it is alone', () => {
    const world = openRoom();
    const warden = put(world, 'warden', { x: 500, y: 450 }, { idle: NEVER });
    play(world, 300);
    expect(distance(warden, world.player)).toBeGreaterThan(250);
  });
});

describe('fliers', () => {
  const block = { x: 380, y: 300, w: 100, h: 300 };

  it('pass over cover, and fire nothing while they are over it', () => {
    const world = openRoom({ cover: [block] });
    const gnat = put(world, 'gnat', { x: 250, y: 450 });
    let over = 0;
    play(world, 200, () => {
      if (!isOverCover(gnat, world.arena)) return;
      over += 1;
      const b = world.enemyBullets;
      for (let i = 0; i < b.count; i++) {
        const fresh = b.x[i] === b.prevX[i] && b.y[i] === b.prevY[i];
        expect(fresh).toBe(false);
      }
    });
    expect(over).toBeGreaterThan(20);
  });

  it('never come to rest over it', () => {
    const world = openRoom({ cover: [block] });
    const gnat = put(world, 'gnat', { x: 400, y: 450 }, { idle: NEVER });
    gnat.def.move = { kind: 'stand' };
    play(world, 200);
    expect(isOverCover(gnat, world.arena)).toBe(false);
  });

  it('pass over walkers', () => {
    const world = openRoom();
    const sentry = put(world, 'sentry', { x: 400, y: 450 }, { idle: NEVER });
    const gnat = put(world, 'gnat', { x: 400, y: 450 }, { idle: NEVER });
    gnat.def.move = { kind: 'stand' };
    play(world, 10);
    expect([sentry.x, gnat.x]).toEqual([400, 400]);
  });
});

describe('walkers of different sizes', () => {
  it('part until they only touch, the bigger one moved less', () => {
    const world = openRoom({ you: { x: 600, y: 800 } });
    const big = put(world, 'mortar', { x: 600, y: 300 }, { idle: NEVER });
    const small = put(world, 'lancer', { x: 610, y: 300 }, { idle: NEVER });
    for (const { def } of [big, small])
      def.move = { kind: 'keepAway', near: 0, far: 2000, strafe: 0, seeksSight: false };
    play(world, 1);
    expect(distance(big, small)).toBeCloseTo(big.def.radius + small.def.radius, 6);
    expect(600 - big.x).toBeLessThan(small.x - 610);
    expect(600 - big.x).toBeGreaterThan(0);
  });
});

describe('in every room of a run', () => {
  const content = loadBuiltInContent();
  const rooms = [...content.rooms.values()].filter((room) => !room.kinds.includes('bay'));

  it.each(rooms.map((room) => [room.id, room] as const))(
    '%s: walkers of every size find their way round the cover to you',
    (_, room) => {
      const arena = buildArena(room);
      const { floor } = arena;
      // From the corners and the middles of the walls, each to where you start.
      const spots = [0.06, 0.5, 0.94].flatMap((u) =>
        [0.08, 0.5, 0.92].map((v) => ({ x: floor.x + floor.w * u, y: floor.y + floor.h * v })),
      );
      for (const id of ['lancer', 'ram', 'gatekeeper']) {
        const { radius } = content.enemies.get(id)!;
        // A boss fights in its own rooms only.
        if (radius > 40 && !room.kinds.includes('boss')) continue;
        const world = openRoom({ you: room.playerStart });
        Object.assign(world.room, structuredClone(room));
        rebuildArena(world);
        const starts = spots.filter((spot) => fitsIn(world.arena, spot, radius));
        expect(starts.length).toBeGreaterThan(3);
        for (const spot of starts) {
          const walker = put(world, id, spot, { idle: NEVER });
          walker.def.move = { kind: 'chase', range: 40 };
          walker.def.moveSpeed = 240;
          let steps = 0;
          for (; steps < 900 && distance(walker, world.player) > radius + 45; steps += 10) {
            play(world, 10);
          }
          expect(steps, `${id} from ${spot.x.toFixed()}, ${spot.y.toFixed()}`).toBeLessThan(900);
          world.enemies.length = 0;
        }
      }
    },
    TIMEOUT,
  );

  it(
    'no enemy leaves the floor, and no walker stands in cover, whatever it does',
    () => {
      const kinds = [...content.enemies.values()].filter(({ rank }) => rank === 'common');
      rooms.forEach((room, k) => {
        const world = openRoom({ seed: k + 1, you: room.playerStart });
        Object.assign(world.room, structuredClone(room));
        rebuildArena(world);
        const { floor } = world.arena;
        const some = [0, 1, 2, 3].map((n) => kinds[(k * 4 + n) % kinds.length]!);
        for (const [n, { id, radius }] of some.entries()) {
          const at = { x: floor.x + floor.w * (0.1 + 0.25 * n), y: floor.y + 40 };
          if (fitsIn(world.arena, at, radius)) put(world, id, at);
        }
        const input = (n: number) => Math.floor(n / 40) % 4;
        for (let n = 0; n < 500; n++) {
          const way = input(n);
          play(world, 1, undefined, {
            ...NO_MOVE,
            moveX: [1, 0, -1, 0][way]!,
            moveY: [0, 1, 0, -1][way]!,
          });
          for (const enemy of world.enemies) {
            const { radius, flies } = enemy.def;
            const { cover } = world.arena;
            const where = `${enemy.def.id} in ${room.id}`;
            expect(enemy.x - radius, where).toBeGreaterThanOrEqual(floor.x - 1e-6);
            expect(enemy.x + radius, where).toBeLessThanOrEqual(floor.x + floor.w + 1e-6);
            expect(enemy.y - radius, where).toBeGreaterThanOrEqual(floor.y - 1e-6);
            expect(enemy.y + radius, where).toBeLessThanOrEqual(floor.y + floor.h + 1e-6);
            if (flies) continue;
            for (const block of cover)
              expect(reach(enemy, radius, block), where).toBeLessThan(1e-6);
          }
        }
      });
    },
    TIMEOUT,
  );
});
