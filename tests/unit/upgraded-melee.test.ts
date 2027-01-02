import { describe, expect, it } from 'vitest';
import { spawnBullet } from '../../src/sim/bullets';
import type { PlayerInput } from '../../src/sim/player';
import { isStaggered } from '../../src/sim/stagger';
import type { World } from '../../src/sim/world';
import { act, acts, add, far, ring, until } from './meleeRange';
import { addTarget } from './shootingRange';

/** What the upgrades in src/data/upgrades/melee.json do, each as its line says. The Rush pack's are in rush.test.ts. */

const FIRE = { fire: true };
const traits = { damage: 1, range: Infinity, pierce: 0, hollow: false };
const left = (world: World) => world.player.weapon.guns.leftArm;

/** Holds the trigger with the heat taken away. */
function cold(world: World, steps: number, to?: { x: number; y: number }): void {
  for (let i = 0; i < steps; i++) {
    world.player.weapon.heat.value = 0;
    act(world, FIRE, to);
  }
}

describe('the wrecking ball’s upgrades', () => {
  it('second weight: two swing on opposite sides, and strike far more often', () => {
    const count = (id: string): number => {
      const world = ring({ leftArm: id });
      addTarget(world, 0, 10_000, -80);
      cold(world, 300);
      return world.tally.enemyHits;
    };
    const world = ring({ leftArm: 'wrecking-ball^weights' });
    cold(world, 60);
    const [one, two] = left(world).ball.weights;
    expect((one!.x + two!.x) / 2).toBeCloseTo(world.player.x, 0);
    expect((one!.y + two!.y) / 2).toBeCloseTo(world.player.y, 0);
    expect(count('wrecking-ball^weights') / count('wrecking-ball')).toBeGreaterThan(1.4);
  });

  it('demolition: breaks crates as it swings, and bursts on what it is thrown at', () => {
    const world = ring({ leftArm: 'wrecking-ball^demolition' });
    const { x, y } = world.player;
    const rect = { x: x + 40, y: y - 20, w: 40, h: 40 };
    const crate = { index: 0, rect, damage: 0, sinceHit: null, sinceBroken: null };
    world.arena = { ...world.arena, cover: [rect], crates: [rect] };
    world.crates = [crate];
    cold(world, 90);
    expect(world.tally.crateBreaks).toBe(1);
    until(world, () => left(world).ball.thrown === null, FIRE);
    const hit = addTarget(world, 170, 10_000);
    const beside = addTarget(world, 180, 10_000, 60);
    const { ballBursts } = world.tally;
    until(world, () => world.tally.ballBursts > ballBursts, FIRE);
    expect(hit.harm).toBeGreaterThan(beside.harm);
    expect(beside.harm).toBe(5);
  });
});

describe('the rip saw’s upgrades', () => {
  it('kickback: sends bullets in front back as yours while it bites', () => {
    const turned = (id: string, bites: boolean): number => {
      const world = ring({ leftArm: id });
      if (bites) addTarget(world, 45, 10_000);
      cold(world, 5);
      for (let k = 0; k < 6; k++) {
        const { x, y } = world.player;
        spawnBullet(world.enemyBullets, x + 60, y + 20, Math.PI, 60, 3, traits);
        cold(world, 2);
      }
      return world.tally.turned;
    };
    expect(turned('rip-saw^kickback', true)).toBe(6);
    expect(turned('rip-saw^kickback', false)).toBe(0);
    expect(turned('rip-saw', true)).toBe(0);
  });

  it('feeder: a kill keeps it at full bite for the next enemy', () => {
    const next = (id: string): number => {
      const world = ring({ leftArm: id });
      addTarget(world, 45, 4);
      while (world.tally.kills === 0) cold(world, 1);
      cold(world, 60);
      const enemy = addTarget(world, 45, 10_000);
      cold(world, 30);
      return enemy.harm;
    };
    expect(next('rip-saw^feeder')).toBeGreaterThan(next('rip-saw') * 1.8);
  });
});

describe('the pile driver’s upgrades', () => {
  it('right through: strikes everything in its line', () => {
    const world = ring({ leftArm: 'pile-driver^through' });
    const line = [50, 80, 120].map((distance) => addTarget(world, distance, 10_000));
    const beside = addTarget(world, 70, 10_000, 60);
    act(world, FIRE);
    expect(line.map(({ harm }) => harm)).toEqual([12, 12, 12]);
    expect(beside.harm).toBe(0);
  });

  it('counterweight: each hit you take adds to the next blow that lands, whenever that is', () => {
    const world = ring({ leftArm: 'pile-driver^counterweight' });
    const hurt = (): void => {
      const { x, y } = world.player;
      spawnBullet(world.enemyBullets, x, y, 0, 0, 3, traits);
      acts(world, 2);
    };
    hurt();
    expect(left(world).pile.extra).toBe(1);
    // A blow at nothing keeps it.
    act(world, FIRE);
    acts(world, 80);
    expect(left(world).pile.extra).toBe(1);
    const enemy = addTarget(world, 60, 10_000);
    act(world, FIRE);
    expect(enemy.harm).toBe(24);
    // What a hit added is spent with the blow.
    acts(world, 80);
    Object.assign(enemy, { x: world.player.x + 60, y: world.player.y });
    act(world, FIRE);
    expect(enemy.harm).toBe(36);
    left(world).pile.extra = 2;
    acts(world, 80);
    Object.assign(enemy, { x: world.player.x + 60, y: world.player.y });
    act(world, FIRE);
    expect(enemy.harm).toBe(72);
  });
});

describe('the grapple’s upgrades', () => {
  it('tether: what it has caught hangs before you, takes the bullets, and is thrown when you let go', () => {
    const world = ring({ leftArm: 'grapple^tether' });
    const husk = add(world, 'husk', 200, 0, { health: 1000 });
    until(world, () => left(world).hook.phase === 'hold', FIRE);
    acts(world, 40, FIRE, { x: 0, y: 200 });
    expect(husk.y - world.player.y).toBeGreaterThan(25);
    expect(Math.abs(husk.x - world.player.x)).toBeLessThan(2);
    const { x, y } = world.player;
    for (let k = 0; k < 4; k++) {
      spawnBullet(world.enemyBullets, x, y + 90 + k * 20, -Math.PI / 2, 200, 3, traits);
    }
    acts(world, 60, FIRE, { x: 0, y: 200 });
    expect(world.tally.blocks).toBe(4);
    expect(world.tally.playerHits).toBe(0);
    act(world, {}, { x: 0, y: 200 });
    acts(world, 30, {}, { x: 0, y: 200 });
    expect(far(husk, world.player)).toBeGreaterThan(150);
  });

  it('slingshot: where a pull ends you fly on the way you steer, for a click as for a hold', () => {
    /** How far up you go in the 0.2 s after a pull to a wall ahead, and how often you were flung. */
    const flown = (id: string, fire: boolean, steer: Partial<PlayerInput>) => {
      const world = ring({ leftArm: id });
      const { x, y } = world.player;
      world.arena = { ...world.arena, cover: [{ x: x + 260, y: y - 150, w: 40, h: 300 }] };
      until(world, () => world.player.haul !== null, FIRE);
      until(world, () => world.player.haul === null, { ...steer, fire });
      const from = world.player.y;
      const { slings } = world.tally;
      acts(world, 12, steer);
      return { up: from - world.player.y, slings };
    };
    const up = { moveY: -1 };
    const plain = flown('grapple', false, up);
    expect(plain.slings).toBe(0);
    for (const fire of [false, true]) {
      const flung = flown('grapple^slingshot', fire, up);
      expect(flung.slings).toBe(1);
      expect(flung.up - plain.up).toBeGreaterThan(40);
      // Steered nowhere, or into what it brought you to, it only ends.
      expect(flown('grapple^slingshot', fire, {}).slings).toBe(0);
      expect(flown('grapple^slingshot', fire, { moveX: 1 }).slings).toBe(0);
    }
  });
});

describe('the shock maul’s upgrades', () => {
  it('aftershock: a second, wider ring follows', () => {
    const world = ring({ leftArm: 'shock-maul^aftershock' });
    const { x, y } = world.player;
    const wide = addTarget(world, 75, 10_000, 115);
    act(world, FIRE, { x: 75, y: 0 });
    until(world, () => world.tally.maulLandings > 0, {}, { x: 75, y: 0 });
    expect(wide.harm).toBe(0);
    spawnBullet(world.enemyBullets, x + 75, y - 110, 0, 0, 3, traits);
    acts(world, 30);
    expect(wide.harm).toBe(7);
    expect(world.enemyBullets.count).toBe(0);
  });

  it('anvil: what is staggered takes double from everything', () => {
    const world = ring({ leftArm: 'shock-maul^anvil', rightArm: 'autocannon' });
    const enemy = addTarget(world, 84, 10_000);
    const shot = (): number => {
      const { harm } = enemy;
      const { x, y } = enemy;
      spawnBullet(world.playerBullets, x - 30, y, 0, 900, 3, traits);
      acts(world, 3);
      return enemy.harm - harm;
    };
    expect(shot()).toBe(1);
    act(world, FIRE);
    until(world, () => world.tally.maulLandings > 0);
    expect(isStaggered(enemy)).toBe(true);
    // Those of the autocannon’s one shot may still be on their way.
    acts(world, 20);
    expect(shot()).toBe(2);
    acts(world, 120);
    expect(shot()).toBe(1);
  });
});
