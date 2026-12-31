import { describe, expect, it } from 'vitest';
import { bodyFits } from '../../src/sim/body';
import type { Build } from '../../src/sim/build';
import { spawnBullet } from '../../src/sim/bullets';
import { isLifted } from '../../src/sim/lift';
import { NO_INPUT, type PlayerInput } from '../../src/sim/player';
import { statsOf, step, type World } from '../../src/sim/world';
import { addTarget, fitted, rest } from './shootingRange';

/** What the upgrades in src/data/upgrades/backs.json do to the older back parts, each as its line says. */

const ABILITY: PlayerInput = { ...NO_INPUT, ability: true };

function range(back: string, parts: Partial<Build> = {}): World {
  const world = fitted({ rightArm: null, head: null, leftArm: 'autocannon', back, ...parts });
  world.arena = { ...world.arena, cover: [] };
  return world;
}

/** An enemy bullet this far to the right that comes at the mech. */
function incoming({ enemyBullets, player }: World, distance: number, speed = 180): void {
  spawnBullet(enemyBullets, player.x + distance, player.y, Math.PI, speed, 4);
}

describe('the pulse’s harvest', () => {
  it('has the bullets it clears fly outward as yours', () => {
    const world = range('pulse^harvest');
    incoming(world, 90);
    step(world, ABILITY);
    expect(world.enemyBullets.count).toBe(0);
    expect(world.playerBullets.count).toBe(1);
    expect(world.playerBullets.vx[0]).toBeGreaterThan(0);
  });
});

describe('the pulse’s standing wave', () => {
  it('stays where you made it, and goes on clearing, for a while', () => {
    const world = range('pulse^standingwave');
    const { x } = world.player;
    step(world, ABILITY);
    for (let i = 0; i < 50; i++) step(world, { ...NO_INPUT, moveX: -1 });
    expect(world.player.x).toBeLessThan(x - 100);
    spawnBullet(world.enemyBullets, x + 60, world.player.y, 0, 0, 4);
    rest(world, 2);
    expect(world.enemyBullets.count).toBe(0);
    rest(world, 240);
    spawnBullet(world.enemyBullets, x + 60, world.player.y, 0, 0, 4);
    rest(world, 2);
    expect(world.enemyBullets.count).toBe(1);
  });
});

describe('the vector jets’ strafing run', () => {
  it('fires your arms through a dash, and only then', () => {
    const shots = (back: string, dash: boolean): number => {
      const world = range(back);
      step(world, { ...NO_INPUT, moveX: 1, dash });
      for (let i = 0; i < 30; i++) step(world, { ...NO_INPUT, moveX: 1 });
      return world.tally.shots;
    };
    expect(shots('vector-jets', true)).toBe(0);
    expect(shots('vector-jets^strafingrun', false)).toBe(0);
    expect(shots('vector-jets^strafingrun', true)).toBeGreaterThan(1);
  });

  it('fires a charged arm in a dash too', () => {
    const world = range('vector-jets^strafingrun', { leftArm: 'charge-lance' });
    step(world, { ...NO_INPUT, moveX: 1, dash: true });
    for (let i = 0; i < 30; i++) step(world, { ...NO_INPUT, moveX: 1 });
    expect(world.tally.shots).toBeGreaterThan(0);
  });
});

describe('the vector jets’ updraft', () => {
  it('lifts you out of everything’s reach for a second, and you hit nothing from there', () => {
    const world = range('vector-jets^updraft');
    const target = addTarget(world, 100, 500);
    step(world, ABILITY);
    expect(isLifted(world.player)).toBe(true);
    incoming(world, 60);
    for (let i = 0; i < 50; i++) step(world, { ...NO_INPUT, fire: true, aimAt: target });
    expect(world.tally.playerHits).toBe(0);
    expect(world.tally.shots).toBe(0);
    rest(world, 15);
    expect(isLifted(world.player)).toBe(false);
    incoming(world, 60);
    rest(world, 30);
    expect(world.tally.playerHits).toBe(1);
  });

  it('carries you over cover, and never puts you down in it', () => {
    const world = range('vector-jets^updraft');
    const { x, y } = world.player;
    // Wider than a second's walk, so that it is over the block when the second ends.
    const block = { x: x + 40, y: y - 80, w: 260, h: 160 };
    world.arena = { ...world.arena, cover: [block] };
    step(world, { ...ABILITY, moveX: 1 });
    for (let i = 0; i < 40; i++) step(world, { ...NO_INPUT, moveX: 1 });
    expect(world.player.x).toBeGreaterThan(block.x);
    for (let i = 0; i < 400 && isLifted(world.player); i++) step(world, { ...NO_INPUT, moveX: 1 });
    expect(isLifted(world.player)).toBe(false);
    expect(world.player.x).toBeGreaterThan(block.x + block.w);
  });

  it('carries you off cover when its second is up, though you walk the other way or stand', () => {
    for (const back of [-1, 0]) {
      const world = range('vector-jets^updraft', { legs: 'sprint-legs' });
      const { x, y } = world.player;
      const block = { x: x + 40, y: y - 80, w: 260, h: 160 };
      world.arena = { ...world.arena, cover: [block] };
      const middle = (): number => Math.sign(block.x + block.w / 2 - world.player.x);
      step(world, { ...ABILITY, moveX: 1 });
      let steps = 0;
      for (; steps < 600 && isLifted(world.player); steps++) {
        step(world, { ...NO_INPUT, moveX: steps < 40 ? 1 : -back * middle() });
      }
      // A second, and a moment more to be carried from the middle of it.
      expect(steps).toBeGreaterThan(58);
      expect(steps).toBeLessThan(90);
      expect(bodyFits(world.player, statsOf(world).player.bodyRadius, world.arena)).toBe(true);
    }
  });
});

describe('the razor fins’ fan', () => {
  it('throws the heat out as blades, more of them the hotter you were', () => {
    const blades = (heat: number): number => {
      const world = range('razor-fins^fan');
      world.player.weapon.heat.value = heat;
      step(world, ABILITY);
      expect(world.tally.vents).toBe(1);
      return world.playerBullets.count;
    };
    expect(blades(95)).toBeGreaterThan(blades(45) + 4);
  });
});

describe('the razor fins’ backdraft', () => {
  it('drags everything toward you before it goes off', () => {
    const world = range('razor-fins^backdraft');
    const target = addTarget(world, 230, 500);
    world.player.weapon.heat.value = 90;
    step(world, ABILITY);
    expect(target.harm).toBe(0);
    rest(world, 40);
    expect(target.x - world.player.x).toBeLessThan(170);
    expect(target.harm).toBeGreaterThan(5);
    expect(world.tally.vents).toBe(1);
  });
});

describe('the aegis’s riposte', () => {
  it('sends the hit it takes out at everything near', () => {
    const harm = (back: string): number => {
      const world = range(back);
      const target = addTarget(world, -120, 500);
      step(world, ABILITY);
      incoming(world, 60);
      rest(world, 40);
      expect(world.tally.aegisBroken).toBe(1);
      return target.harm;
    };
    expect(harm('aegis-projector')).toBe(0);
    expect(harm('aegis-projector^riposte')).toBeGreaterThan(10);
  });

  it('takes the hit that met it and no other bullet, though its ring clears those near', () => {
    for (const others of [0, 1, 3]) {
      const world = range('aegis-projector^riposte');
      const { x, y } = world.player;
      step(world, ABILITY);
      // Near ones go with the ring, and take the places of others in the store as they do.
      for (let k = 0; k < others; k++) spawnBullet(world.enemyBullets, x + 60, y + 30, 0, 0, 4);
      incoming(world, 60);
      for (let k = 0; k < others; k++) spawnBullet(world.enemyBullets, x + 400, y, 0, 0, 4);
      rest(world, 40);
      expect(world.tally.aegisBroken).toBe(1);
      expect(world.enemyBullets.count).toBe(others);
      const left = world.enemyBullets.x.slice(0, others);
      expect(Array.from(left)).toEqual(Array(others).fill(x + 400));
    }
  });
});

describe('the aegis’s dome', () => {
  it('stays where you raised it, keeps bullets and bodies out, and lets your shots out', () => {
    const world = range('aegis-projector^dome');
    const { x, y } = world.player;
    step(world, ABILITY);
    incoming(world, 160);
    const crosser = addTarget(world, 80, 500);
    for (let i = 0; i < 90; i++) step(world, { ...NO_INPUT, fire: true, aimAt: { x: x + 300, y } });
    expect(world.tally.playerHits).toBe(0);
    expect(world.enemyBullets.count).toBe(0);
    expect(crosser.x - x).toBeGreaterThanOrEqual(95);
    expect(crosser.harm).toBeGreaterThan(0);
    // It took no hit, so it is there still. Out of it you are as you were.
    expect(world.field.wards).toHaveLength(1);
    for (let i = 0; i < 50; i++) step(world, { ...NO_INPUT, moveX: -1 });
    incoming(world, 60);
    rest(world, 30);
    expect(world.tally.playerHits).toBe(1);
  });
});
