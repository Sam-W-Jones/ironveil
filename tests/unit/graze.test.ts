import { describe, expect, it } from 'vitest';
import { spawnBullet } from '../../src/sim/bullets';
import { NO_INPUT, type PlayerInput } from '../../src/sim/player';
import { defaultTuning } from '../../src/config/tuning';
import { loadBuiltInContent } from '../../src/data/content';
import { abilitiesOf } from '../../src/sim/abilities';
import { openRoom, put } from './foes';
import type { World } from '../../src/sim/world';
import { createWorld, statsOf, step } from '../../src/sim/world';

/** Grazes: a bullet that passes close by and misses (graze.ts). */

const HITBOX = 4;
const BULLET = 5;

/** A room with you standing at (600, 450), whom bullets can hurt. */
function room(): World {
  const world = openRoom();
  world.invulnerable = false;
  world.tuning.armour.hitInvulnMs = 0;
  return world;
}

/** A bullet flying right along y = 450 + offset, from x = 300, at `speed` px/s. */
function fly(world: World, offset: number, speed = 300, radius = BULLET) {
  spawnBullet(world.enemyBullets, 300, 450 + offset, 0, speed, radius);
}

function play(world: World, steps: number, input: PlayerInput = NO_INPUT): void {
  for (let n = 0; n < steps; n++) step(world, input);
}

const edge = HITBOX + BULLET;

describe('grazing', () => {
  it('counts a bullet that passes within reach once, and sheds heat', () => {
    const world = room();
    fly(world, edge + 10);
    let before = 0;
    while (world.tally.grazes === 0 && world.tick < 200) {
      world.player.weapon.heat.value = 20;
      before = world.player.weapon.heat.value;
      step(world, NO_INPUT);
    }
    // The step's own cooling is 0.5, and the near miss takes its heat off besides.
    expect(before - world.player.weapon.heat.value).toBeCloseTo(0.5 + world.tuning.graze.heat, 5);
    expect(world.grazes).toHaveLength(1);
    play(world, 100);
    expect(world.tally.grazes).toBe(1);
    expect(world.tally.playerHits).toBe(0);
  });

  it('counts it in the step it begins to move away, not before', () => {
    const world = room();
    fly(world, edge + 10, 300);
    // 300 px to the closest point at 5 px a step is 60 steps.
    play(world, 50);
    expect(world.tally.grazes).toBe(0);
    play(world, 20);
    expect(world.tally.grazes).toBe(1);
  });

  it('leaves a bullet that stays out of reach', () => {
    const world = room();
    fly(world, edge + world.tuning.graze.reachPx + 4);
    play(world, 120);
    expect(world.tally.grazes).toBe(0);
  });

  it('does not count a bullet that hits you, however near it came first', () => {
    const world = room();
    fly(world, 0);
    play(world, 120);
    expect(world.tally.playerHits).toBe(1);
    expect(world.tally.grazes).toBe(0);
  });

  it('does not count what starts near and flies away', () => {
    const world = room();
    spawnBullet(world.enemyBullets, 600 + 30, 450 + edge + 8, 0, 300, BULLET);
    play(world, 60);
    expect(world.tally.grazes).toBe(0);
  });

  it('does not count phantoms, resting mines, or a bullet that ends as it passes', () => {
    const world = room();
    fly(world, edge + 8);
    world.enemyBullets.phantom[0] = 1;
    spawnBullet(world.enemyBullets, 700, 450 + edge + 8, 0, 0, BULLET, {
      damage: 1,
      range: Infinity,
      pierce: 0,
      life: 600,
    });
    // You walk past the mine, close enough to graze it, and back.
    play(world, 60, { ...NO_INPUT, moveX: 1 });
    play(world, 60, { ...NO_INPUT, moveX: -1 });
    expect(world.tally.grazes).toBe(0);
    // A real bullet whose range ends just past you.
    const ends = room();
    spawnBullet(ends.enemyBullets, 300, 450 + edge + 8, 0, 300, BULLET, {
      damage: 1,
      range: 305,
      pierce: 0,
    });
    play(ends, 120);
    expect(ends.tally.grazes).toBe(0);
    // The same with a range that outlasts the pass.
    const goes = room();
    spawnBullet(goes.enemyBullets, 300, 450 + edge + 8, 0, 300, BULLET);
    play(goes, 120);
    expect(goes.tally.grazes).toBe(1);
  });

  it('does not count while you cannot be hit', () => {
    const world = room();
    world.invulnerable = true;
    fly(world, edge + 8);
    play(world, 120);
    expect(world.tally.grazes).toBe(0);
    // Nor a bullet that passes just behind the one that hit you.
    const hit = room();
    hit.tuning.armour.hitInvulnMs = 1000;
    fly(hit, 0);
    spawnBullet(hit.enemyBullets, 288, 450 + edge + 8, 0, 300, BULLET);
    play(hit, 120);
    expect(hit.tally.playerHits).toBe(1);
    expect(hit.tally.grazes).toBe(0);
    const free = room();
    fly(free, 0);
    spawnBullet(free.enemyBullets, 288, 450 + edge + 8, 0, 300, BULLET);
    play(free, 120);
    expect(free.tally.grazes).toBe(1);
    // Nor in a dash.
    const dashing = room();
    play(dashing, 1, { ...NO_INPUT, moveX: -1, dash: true });
    expect(dashing.player.dash.age).not.toBeNull();
    fly(dashing, edge + 8);
    dashing.enemyBullets.x[0] = 560;
    play(dashing, 8);
    expect(dashing.player.dash.age).not.toBeNull();
    expect(dashing.tally.grazes).toBe(0);
    const walking = room();
    fly(walking, edge + 8);
    walking.enemyBullets.x[0] = 560;
    play(walking, 60);
    expect(walking.tally.grazes).toBe(1);
  });

  it('counts a slow bullet, and one you walk beside, once', () => {
    const slow = room();
    fly(slow, edge + 10, 20);
    play(slow, 1500);
    expect(slow.tally.grazes).toBe(1);
    // Walking along beside a bullet moving the same way.
    const beside = room();
    spawnBullet(beside.enemyBullets, 400, 450 + edge + 6, 0, 150, BULLET);
    beside.player.x = beside.player.prevX = 400;
    for (let n = 0; n < 150; n++) {
      step(beside, { ...NO_INPUT, moveX: n % 40 < 20 ? 1 : 0.4 });
    }
    expect(beside.tally.grazes).toBe(1);
  });

  it('counts a run stat, and a back part recharges sooner', () => {
    const world = room();
    Object.assign(world.player.build, { back: 'pulse' });
    world.player.backs.back.pulse.age = 0;
    fly(world, edge + 10);
    play(world, 120);
    expect(world.player.backs.back.pulse.age).toBe(
      120 + Math.ceil((world.tuning.graze.rechargeMs / 1000) * 60),
    );
  });

  it.each(['pulse', 'razor-fins', 'stillness', 'rush-pack', 'exchange', 'vector-jets^updraft'])(
    'has a %s back sooner, whatever Q does with it',
    (back) => {
      const charge = (bullets: number): number => {
        const world = room();
        Object.assign(world.player.build, { back });
        const target = put(world, 'husk', { x: 750, y: 450 }, { idle: -1e9 });
        const aimAt = { x: target.x, y: target.y };
        const [ability] = abilitiesOf(world.player, statsOf(world));
        expect(ability!.charge).toBe(1);
        // Fins have to be hot to do anything.
        world.player.weapon.heat.value = 60;
        play(world, 80, { ...NO_INPUT, ability: true, aimAt });
        play(world, 20);
        world.enemies.length = 0;
        for (let k = 0; k < bullets; k++) {
          const { x, y } = world.player;
          spawnBullet(world.enemyBullets, x - 100 - 40 * k, y + edge + 10, 0, 300, BULLET);
        }
        play(world, 60);
        expect(world.tally.grazes).toBe(bullets);
        return abilitiesOf(world.player, statsOf(world))[0]!.charge;
      };
      expect(charge(3)).toBeGreaterThan(charge(0) + 0.03);
    },
  );
});

describe('grazing in a run', () => {
  it('adds to the run stats as well as the tally', () => {
    const content = loadBuiltInContent();
    const world = createWorld({ seed: 3, tuning: defaultTuning(), content, mode: 'run' });
    world.enemies.length = 0;
    world.enemyBullets.count = 0;
    world.player.x = world.player.prevX = 600;
    world.player.y = world.player.prevY = 450;
    spawnBullet(world.enemyBullets, 300, 450 + edge + 10, 0, 300, BULLET);
    play(world, 120);
    expect(world.tally.grazes).toBe(1);
    expect(world.run!.stats.grazes).toBe(1);
  });
});
