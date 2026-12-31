import { describe, expect, it } from 'vitest';
import { bodyFits } from '../../src/sim/body';
import { spawnBullet } from '../../src/sim/bullets';
import { abilitiesOf } from '../../src/sim/abilities';
import { statsOf, type World } from '../../src/sim/world';
import { act, acts, add, blowOf, far, ring, until } from './meleeRange';
import { addTarget } from './shootingRange';

/** The Rush pack: Q throws you at the enemy you point at, and your melee arms strike as you arrive. */

const Q = { ability: true };
const ready = (world: World): number =>
  abilitiesOf(world.player, statsOf(world)).find(({ kind }) => kind === 'rush')!.charge;

describe('the rush pack', () => {
  it('throws you at the enemy you point at, past those nearer', () => {
    const world = ring({ leftArm: 'arc-blade', back: 'rush-pack' });
    const wanted = addTarget(world, 220, 1000);
    const nearer = addTarget(world, 100, 1000, 90);
    act(world, Q, { x: 220, y: 0 });
    const steps = until(world, () => world.player.haul === null, {}, { x: 220, y: 0 });
    expect(steps).toBeLessThan(20);
    expect(far(world.player, wanted)).toBeLessThan(40);
    acts(world, 5);
    // The blade struck as you arrived, with no trigger held.
    expect(wanted.harm).toBe(6);
    expect(nearer.harm).toBe(0);
    expect(world.tally.sweeps).toBe(1);
  });

  it('has every melee arm strike, and no gun', () => {
    const arms = ['wrecking-ball', 'rip-saw', 'pile-driver', 'grapple', 'shock-maul'];
    for (const id of [...arms, 'autocannon']) {
      const world = ring({ leftArm: id, back: 'rush-pack' });
      const enemy = addTarget(world, 200, 1000);
      act(world, Q);
      until(world, () => world.player.haul === null);
      acts(world, 3);
      expect(enemy.harm, id).toBeCloseTo(blowOf(id), 5);
    }
  });

  it('lets nothing hurt you on the way, nor just after', () => {
    const world = ring({ leftArm: 'arc-blade', back: 'rush-pack' });
    addTarget(world, 300, 1000);
    act(world);
    world.player.guard.segments = 0;
    const traits = { damage: 1, range: Infinity, pierce: 0, hollow: false };
    const { x, y } = world.player;
    for (let k = 0; k < 40; k++)
      spawnBullet(world.enemyBullets, x + 20 + k * 8, y, 0, 0, 4, traits);
    act(world, Q);
    until(world, () => world.player.haul === null);
    acts(world, 10);
    expect(world.player.armour.lost).toBe(0);
    acts(world, 30);
    expect(world.player.armour.lost).toBe(1);
  });

  it('uses nothing up with nothing to go for', () => {
    const world = ring({ leftArm: 'arc-blade', back: 'rush-pack' });
    act(world, Q);
    expect(ready(world)).toBe(1);
    // Behind cover it cannot be reached.
    const enemy = addTarget(world, 200, 1000);
    const { x, y } = world.player;
    world.arena = { ...world.arena, cover: [{ x: x + 80, y: y - 60, w: 30, h: 120 }] };
    act(world, Q);
    expect(ready(world)).toBe(1);
    expect(enemy.harm).toBe(0);
    world.arena = { ...world.arena, cover: [] };
    act(world, Q);
    expect(ready(world)).toBeLessThan(0.1);
  });

  it('comes out behind what it went for with follow through, unless there is no room', () => {
    const side = (wall: boolean): World & { boss: ReturnType<typeof add> } => {
      const world = ring({ leftArm: 'arc-blade', back: 'rush-pack^follow' });
      const boss = add(world, 'gatekeeper', 200, 0, { health: 1000, moveSpeed: 0 });
      const { x, y } = world.player;
      if (wall) world.arena = { ...world.arena, cover: [{ x: x + 250, y: y - 90, w: 40, h: 180 }] };
      act(world, Q);
      until(world, () => world.player.haul === null);
      acts(world, 3, {}, { x: boss.x - world.player.x, y: 0 });
      return Object.assign(world, { boss });
    };
    const open = side(false);
    expect(open.player.x).toBeGreaterThan(open.boss.x + 46);
    expect(Math.cos(open.player.aim)).toBeLessThan(-0.99);
    expect(open.boss.harm).toBe(6);
    expect(open.tally.playerHits).toBe(0);
    const blocked = side(true);
    expect(blocked.player.x).toBeLessThan(blocked.boss.x - 46);
    expect(blocked.boss.harm).toBe(6);
    expect(bodyFits(blocked.player, 14, blocked.arena)).toBe(true);
  });

  it('is ready again at once with chain, if what it went for is destroyed', () => {
    const after = (id: string, health: number): number => {
      const world = ring({ leftArm: 'pile-driver', back: id });
      addTarget(world, 200, health);
      act(world, Q);
      until(world, () => world.player.haul === null);
      acts(world, 5);
      return ready(world);
    };
    expect(after('rush-pack^chain', 20)).toBe(1);
    expect(after('rush-pack^chain', 200)).toBeLessThan(0.2);
    expect(after('rush-pack', 20)).toBeLessThan(0.2);
  });
});
