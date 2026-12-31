import { describe, expect, it } from 'vitest';
import { throwEnemy } from '../../src/sim/enemyShove';
import { isStaggered, stagger } from '../../src/sim/stagger';
import { act, acts, add, far, ring, until } from './meleeRange';

/** What a melee hit does to small enemies, and what a throw against something solid does to any. */

describe('a melee hit', () => {
  it('stops a small enemy, which loses what it was about to do', () => {
    const world = ring({ leftArm: 'arc-blade' });
    const ram = add(world, 'ram', 60, 0, { health: 500 });
    until(world, () => ram.windup !== null);
    until(world, () => world.tally.enemyHits > 0, { fire: true });
    expect(isStaggered(ram)).toBe(true);
    expect(ram.attack).toBeNull();
    expect(ram.warning).toBeNull();
    const { x, y } = ram;
    acts(world, 20);
    expect(far(ram, { x, y })).toBeLessThan(1);
    acts(world, 40);
    expect(isStaggered(ram)).toBe(false);
  });

  it('leaves elites and bosses at what they were doing', () => {
    const world = ring({ leftArm: 'arc-blade' });
    const [trait] = [...world.content.elites.values()];
    const elite = add(world, 'husk', 60, -20, { health: 500 });
    (elite.traits as unknown[]).push(trait);
    const boss = add(world, 'gatekeeper', 90, 30, { health: 5000 });
    until(world, () => world.tally.enemyHits >= 2, { fire: true });
    expect(isStaggered(elite)).toBe(false);
    expect(isStaggered(boss)).toBe(false);
  });

  it('makes its touch harmless meanwhile', () => {
    const world = ring({});
    const husk = add(world, 'husk', 0);
    stagger(husk, 1000);
    acts(world, 30);
    expect(world.tally.playerHits).toBe(0);
    acts(world, 60);
    expect(world.tally.playerHits).toBeGreaterThan(0);
  });
});

describe('an enemy thrown against a wall', () => {
  it('is hurt there once, staggers, and ends clear of it', () => {
    const world = ring({});
    const husk = add(world, 'husk', 100, 0, { health: 100 });
    const { floor } = world.arena;
    husk.x = floor.x + floor.w - husk.def.radius - 40;
    throwEnemy(husk, 0, 200, 9);
    acts(world, 30);
    expect(husk.harm).toBe(9);
    expect(world.tally.slams).toBe(1);
    expect(husk.x).toBeLessThanOrEqual(floor.x + floor.w - husk.def.radius + 0.01);
    acts(world, 60);
    expect(husk.harm).toBe(9);
  });

  it('is not hurt in the open, nor by a wall it walks into later', () => {
    const world = ring({});
    const husk = add(world, 'husk', 100, 0, { health: 100 });
    throwEnemy(husk, 0, 60, 9);
    acts(world, 40);
    expect(husk.harm).toBe(0);
    expect(husk.slam).toBe(0);
  });

  it('leaves a boss where it stands', () => {
    const world = ring({});
    const boss = add(world, 'gatekeeper', 200);
    throwEnemy(boss, 0, 300, 9);
    act(world);
    expect(boss.slam).toBe(0);
    expect(boss.shove).toEqual({ x: 0, y: 0 });
  });
});
