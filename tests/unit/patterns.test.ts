import { describe, expect, it } from 'vitest';
import { createBulletStore } from '../../src/sim/bullets';
import { createEmitter, isFiring, startPattern, stepEmitter } from '../../src/sim/patterns';
import { Rng } from '../../src/sim/rng';
import { STEPS_PER_SECOND } from '../../src/sim/time';
import {
  createRun,
  degrees,
  expectAngles,
  headings,
  muzzle,
  pattern,
  room,
  run,
} from './patternRun';

describe('one volley', () => {
  it("fires one bullet along the shooter's facing, with the pattern's speed, size and damage", () => {
    const { bullets } = run(
      pattern({ speed: 600, bulletRadius: 4, damage: 2 }),
      1,
      muzzle({ facing: 1 }),
    );
    expect(bullets.count).toBe(1);
    expect(Math.atan2(bullets.vy[0], bullets.vx[0])).toBeCloseTo(1, 12);
    expect(Math.hypot(bullets.vx[0], bullets.vy[0])).toBeCloseTo(600 / STEPS_PER_SECOND, 12);
    expect([bullets.x[0], bullets.y[0], bullets.prevX[0], bullets.prevY[0]]).toEqual([
      500, 500, 500, 500,
    ]);
    expect([bullets.radius[0], bullets.damage[0]]).toEqual([4, 2]);
  });

  it('fires bulletsPerVolley bullets, whatever the spread', () => {
    for (const [count, spreadDeg] of [
      [1, 0],
      [1, 90],
      [3, 30],
      [7, 180],
      [12, 360],
      [40, 360],
    ]) {
      const { bullets } = run(pattern({ bulletsPerVolley: count, spreadDeg }), 1);
      expect(bullets.count, `${count} over ${spreadDeg}°`).toBe(count);
    }
  });

  it('spaces a full ring evenly all the way round, the first bullet on the centre', () => {
    const { bullets } = run(
      pattern({ bulletsPerVolley: 12, spreadDeg: 360 }),
      1,
      muzzle({ facing: Math.PI / 2 }),
    );
    expectAngles(
      headings(bullets),
      Array.from({ length: 12 }, (_, i) => (90 + 30 * i) % 360),
    );
  });

  it('runs an arc evenly from edge to edge, centred on the facing', () => {
    const five = run(
      pattern({ bulletsPerVolley: 5, spreadDeg: 90 }),
      1,
      muzzle({ facing: Math.PI }),
    );
    expectAngles(headings(five.bullets), [135, 157.5, 180, 202.5, 225]);
    // An even count leaves the centre between two bullets.
    const two = run(pattern({ bulletsPerVolley: 2, spreadDeg: 60 }), 1);
    expectAngles(headings(two.bullets), [330, 30]);
  });

  it('puts a lone bullet on the centre, whatever its spread', () => {
    const { bullets } = run(pattern({ spreadDeg: 90 }), 1, muzzle({ facing: 0.5 }));
    expectAngles(headings(bullets), [degrees(0.5)]);
  });
});

describe('aim', () => {
  it("'fixed' follows the shooter's facing at each volley", () => {
    const { bullets, emitter } = createRun();
    startPattern(emitter, pattern({ volleys: 2, volleyIntervalMs: 100 }));
    stepEmitter(emitter, muzzle({ facing: 0 }), bullets, room(), new Rng(1));
    for (let i = 0; i < 6; i++) {
      stepEmitter(emitter, muzzle({ facing: Math.PI / 2 }), bullets, room(), new Rng(1));
    }
    expectAngles(headings(bullets), [0, 90]);
  });

  it("'player' aims each volley at the target where it is then", () => {
    const { bullets, emitter } = createRun();
    startPattern(emitter, pattern({ aim: 'player', volleys: 2, volleyIntervalMs: 100 }));
    const at = (x: number, y: number) => muzzle({ facing: 2, target: { x, y } });
    stepEmitter(emitter, at(700, 500), bullets, room(), new Rng(1));
    for (let i = 0; i < 6; i++) stepEmitter(emitter, at(400, 400), bullets, room(), new Rng(1));
    expectAngles(headings(bullets), [0, 225]);
  });

  it("'player' centres a ring on the target too", () => {
    const def = pattern({ aim: 'player', bulletsPerVolley: 4, spreadDeg: 360 });
    const { bullets } = run(def, 1, muzzle({ target: { x: 500, y: 900 } }));
    expectAngles(headings(bullets), [90, 180, 270, 0]);
  });

  it("'player' with no target, or a target on the muzzle, aims like 'fixed'", () => {
    const def = pattern({ aim: 'player' });
    const none = run(def, 1, muzzle({ facing: 1, target: null }));
    const onTop = run(def, 1, muzzle({ facing: 1, target: { x: 500, y: 500 } }));
    expectAngles(headings(none.bullets), [degrees(1)]);
    expectAngles(headings(onTop.bullets), [degrees(1)]);
  });

  it("'random' draws each volley's centre from the world's generator, keeping its spread", () => {
    const def = pattern({
      aim: 'random',
      bulletsPerVolley: 3,
      spreadDeg: 360,
      volleys: 4,
      volleyIntervalMs: 50,
    });
    const a = run(def, 10, muzzle(), new Rng(9));
    const b = run(def, 10, muzzle(), new Rng(9));
    expect(headings(a.bullets)).toEqual(headings(b.bullets));
    const centres = [0, 3, 6, 9].map((i) => headings(a.bullets)[i]!);
    expect(new Set(centres).size).toBe(4);
    for (const first of [0, 3, 6, 9]) {
      const turn = (i: number) =>
        (headings(a.bullets)[first + i]! - centres[first / 3]! + 360) % 360;
      expect(turn(1)).toBeCloseTo(120, 9);
      expect(turn(2)).toBeCloseTo(240, 9);
    }
    const c = run(def, 10, muzzle(), new Rng(10));
    expect(headings(c.bullets)).not.toEqual(headings(a.bullets));
  });
});

describe('the muzzle', () => {
  it('starts each bullet reach px out along its own heading, drawn from there', () => {
    const def = pattern({ bulletsPerVolley: 4, spreadDeg: 360 });
    const { bullets } = run(def, 1, muzzle({ reach: 24 }));
    const at = Array.from({ length: 4 }, (_, i) => [
      bullets.x[i],
      bullets.y[i],
      bullets.prevX[i],
      bullets.prevY[i],
    ]);
    const expected = [
      [524, 500],
      [500, 524],
      [476, 500],
      [500, 476],
    ];
    at.forEach(([x, y, px, py], i) => {
      expect(x).toBeCloseTo(expected[i]![0]!, 9);
      expect(y).toBeCloseTo(expected[i]![1]!, 9);
      expect([px, py]).toEqual([x, y]);
    });
  });

  it('loses a bullet whose way out is blocked, and still fires the rest', () => {
    // A block 10 px right of the shooter's centre, inside the 24 px reach.
    const block = { x: 510, y: 480, w: 16, h: 40 };
    const def = pattern({ bulletsPerVolley: 2, spreadDeg: 180 });
    const bullets = createBulletStore(8);
    const emitter = createEmitter();
    startPattern(emitter, def);
    // Facing down, the two bullets head left and right.
    stepEmitter(
      emitter,
      muzzle({ facing: Math.PI / 2, reach: 24 }),
      bullets,
      room([block]),
      new Rng(1),
    );
    expect(bullets.count).toBe(1);
    expect(bullets.x[0]).toBeCloseTo(476, 9);
  });

  it('fires what fits when the store fills, and no more', () => {
    const bullets = createBulletStore(5);
    const emitter = createEmitter();
    startPattern(
      emitter,
      pattern({ bulletsPerVolley: 12, spreadDeg: 360, volleys: 2, volleyIntervalMs: 100 }),
    );
    for (let i = 0; i < 10; i++) stepEmitter(emitter, muzzle(), bullets, room(), new Rng(1));
    expect(bullets.count).toBe(5);
    expect(isFiring(emitter)).toBe(false);
  });
});
