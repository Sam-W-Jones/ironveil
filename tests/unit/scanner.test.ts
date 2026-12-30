import { describe, expect, it } from 'vitest';
import { createEnemy, type Enemy } from '../../src/sim/enemies';
import { NO_INPUT } from '../../src/sim/player';
import { forecast, nextPattern } from '../../src/sim/scanner';
import { step, type World } from '../../src/sim/world';
import { makeWorld } from './worlds';

/** A quiet room with one Husk on open floor at (880, 580), 240 px to your right, and you cannot be hit. */
function withHusk(warmupMs: number): { world: World; husk: Enemy } {
  const world = makeWorld(3, 0);
  world.tuning.enemies.warmupMs = warmupMs;
  world.invulnerable = true;
  const husk = createEnemy(0, world.content.enemies.get('husk')!, { x: 880, y: 580 }, 0, world.rng);
  world.enemies.push(husk);
  return { world, husk };
}

describe("the scanner's timing", () => {
  for (const warmupMs of [0, 600]) {
    it(`foretells the very step each pattern starts in, with a warmup of ${warmupMs} ms`, () => {
      const { world, husk } = withHusk(warmupMs);
      // The step each pattern was foretold to start in, from every step before it.
      let foretold: number[] = [];
      let checked = 0;
      for (let k = 0; k < 600; k++) {
        const next = nextPattern(husk, world.content, world.tuning.enemies);
        if (next) foretold.push(world.tick + next.steps);
        const before = husk.next;
        step(world, NO_INPUT);
        if (husk.next === before) continue;
        // A pattern started in the step just taken, numbered tick - 1.
        expect(new Set(foretold)).toEqual(new Set([world.tick]));
        foretold = [];
        checked += 1;
      }
      // Burst, ring, burst, ring and more: each foretold from its first step.
      expect(checked).toBeGreaterThanOrEqual(6);
    });
  }

  it('says nothing while a pattern is under way', () => {
    const { world, husk } = withHusk(0);
    while (husk.emitter.pattern === null) step(world, NO_INPUT);
    expect(nextPattern(husk, world.content, world.tuning.enemies)).toBeNull();
  });

  it('warns only within warnMs of the next pattern', () => {
    const { world, husk } = withHusk(0);
    const warn = (ms: number) =>
      forecast(husk, world.content, world.tuning.enemies, world.player, ms);
    const { steps } = nextPattern(husk, world.content, world.tuning.enemies)!;
    // 1000 ms is 60 steps.
    expect(warn((steps * 1000) / 60)).not.toBeNull();
    expect(warn(((steps - 1) * 1000) / 60)).toBeNull();
  });
});

describe("the scanner's lines", () => {
  /** Steps until the Husk is about to start this pattern, and returns the forecast. */
  function aboutToFire(patternId: string) {
    const { world, husk } = withHusk(0);
    for (let k = 0; k < 2000; k++) {
      const next = nextPattern(husk, world.content, world.tuning.enemies);
      if (next?.pattern.id === patternId && next.steps === 1) {
        return {
          world,
          husk,
          warning: forecast(husk, world.content, world.tuning.enemies, world.player, 500)!,
        };
      }
      step(world, NO_INPUT);
    }
    throw new Error(`no ${patternId}`);
  }

  it('point an aimed volley at you', () => {
    const { world, husk, warning } = aboutToFire('husk-burst');
    const toYou = Math.atan2(world.player.y - husk.y, world.player.x - husk.x);
    expect(warning.headings).toHaveLength(1);
    expect(warning.headings[0]).toBeCloseTo(toYou, 9);
  });

  it('show every bullet of a ring, centred on you, where they then go', () => {
    const { world, husk, warning } = aboutToFire('husk-ring');
    expect(warning.headings).toHaveLength(12);
    const toYou = Math.atan2(world.player.y - husk.y, world.player.x - husk.x);
    expect(warning.headings[0]).toBeCloseTo(toYou, 9);
    // In the next step the ring fires: its bullets head as foretold, from
    // where the Husk is then. The last burst's bullets are cleared first.
    world.enemyBullets.count = 0;
    step(world, NO_INPUT);
    const shots = world.enemyBullets;
    expect(shots.count).toBe(12);
    for (let i = 0; i < 12; i++) {
      const heading = Math.atan2(shots.vy[i], shots.vx[i]);
      const miss = Math.atan2(
        Math.sin(heading - warning.headings[i]),
        Math.cos(heading - warning.headings[i]),
      );
      expect(Math.abs(miss), `bullet ${i}`).toBeLessThan(0.01);
    }
  });

  it('cannot foresee a random aim', () => {
    const { world, husk } = withHusk(0);
    world.content.patterns.get('husk-burst')!.aim = 'random';
    world.content.patterns.get('husk-ring')!.aim = 'random';
    const warning = forecast(husk, world.content, world.tuning.enemies, world.player, 10_000);
    expect(warning?.headings).toEqual([]);
  });

  it('say nothing of a mine, or of a wall with a gap in it', () => {
    const { world, husk } = withHusk(0);
    const lines = (change: object): number => {
      for (const id of ['husk-burst', 'husk-ring']) {
        Object.assign(world.content.patterns.get(id)!, { speed: 200, wall: undefined }, change);
      }
      const { content, tuning, player } = world;
      return forecast(husk, content, tuning.enemies, player, 10_000)!.headings.length;
    };
    expect(lines({})).toBeGreaterThan(0);
    expect(lines({ speed: 0 })).toBe(0);
    expect(lines({ wall: world.content.patterns.get('gate-wall')!.wall })).toBe(0);
  });

  it('never change what happens', () => {
    const watched = withHusk(600);
    const unwatched = withHusk(600);
    for (let k = 0; k < 400; k++) {
      forecast(
        watched.husk,
        watched.world.content,
        watched.world.tuning.enemies,
        watched.world.player,
        500,
      );
      step(watched.world, NO_INPUT);
      step(unwatched.world, NO_INPUT);
    }
    expect(watched.world.rng.next()).toBe(unwatched.world.rng.next());
    expect(watched.world.enemyBullets.count).toBe(unwatched.world.enemyBullets.count);
    expect([watched.husk.x, watched.husk.y]).toEqual([unwatched.husk.x, unwatched.husk.y]);
  });
});
