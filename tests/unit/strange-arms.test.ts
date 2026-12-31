import { describe, expect, it } from 'vitest';
import { spawnBullet } from '../../src/sim/bullets';
import { statsOf } from '../../src/sim/world';
import { distance, put } from './foes';
import { dummy, hold, strangeRoom } from './strangeFit';

/** The strange arms: what each says it does, it does. */

describe('Orrery', () => {
  const aimAt = { x: 1100, y: 450 };

  it('keeps every shot round you, more and more of them, wherever you go', () => {
    const world = strangeRoom({ leftArm: 'orrery' });
    const { player, playerBullets: shots } = world;
    hold(world, { fire: true, aimAt }, 60);
    const early = shots.count;
    hold(world, { fire: true, aimAt, moveX: 1 }, 120);
    expect(shots.count).toBeGreaterThan(early);
    const { radius, ringGap } = statsOf(world).guns.leftArm!.orbit!;
    for (let i = 0; i < shots.count; i++) {
      const far = distance(player, { x: shots.x[i]!, y: shots.y[i]! });
      expect(far).toBeLessThan(radius + 2 * ringGap + 1);
    }
    // They go through cover on their rings, and are at them from all sides.
    const sides = new Set(
      Array.from({ length: shots.count }, (_, i) => (shots.x[i]! > player.x ? 1 : -1)),
    );
    expect(sides.size).toBe(2);
  });

  it('cuts what they touch, again and again, and eats the bullets that meet them', () => {
    const world = strangeRoom({ leftArm: 'orrery' });
    const husk = dummy(world, 300, 512);
    hold(world, { fire: true, aimAt }, 100);
    const once = husk.harm;
    expect(once).toBeGreaterThan(4);
    hold(world, { fire: true, aimAt }, 60);
    expect(husk.harm).toBeGreaterThan(once);
    for (let k = 0; k < 8; k++) {
      spawnBullet(world.enemyBullets, world.player.x - 60, 450, 0, 0, 5);
    }
    hold(world, { fire: true, aimAt }, 60);
    expect(world.tally.eaten).toBeGreaterThan(0);
  });

  it('lets them all fly where you point once the trigger is free', () => {
    const world = strangeRoom({ leftArm: 'orrery' });
    const target = dummy(world, 900, 450);
    hold(world, { fire: true, aimAt: target }, 100);
    const kept = world.playerBullets.count;
    expect(target.harm).toBe(0);
    hold(world, { aimAt: target }, 80);
    expect(target.harm).toBe(kept * 2);
    expect([world.tally.strange.orbitsLetGo, world.playerBullets.count]).toEqual([1, 0]);
  });

  it('has room for so many, and the oldest flies to make way', () => {
    const world = strangeRoom({ leftArm: 'orrery' });
    (world.content.parts.get('orrery') as { heatPerShot: number }).heatPerShot = 0;
    const { most } = statsOf(world).guns.leftArm!.orbit!;
    hold(world, { fire: true, aimAt }, 60 * 6);
    const { orbit, count } = world.playerBullets;
    expect([...orbit.subarray(0, count)].filter((ring) => ring > 0)).toHaveLength(most);
  });
});

describe('Homecoming', () => {
  it('begins at the far wall, and comes back to you through cover and everything else', () => {
    const cover = [{ x: 800, y: 300, w: 60, h: 300 }];
    const world = strangeRoom({ leftArm: 'homecoming' }, { cover });
    const { player, playerBullets: shots } = world;
    const [near, far] = [dummy(world, 500, 450), dummy(world, 1000, 450)];
    hold(world, { fire: true, aimAt: { x: 1100, y: 450 } });
    expect(shots.count).toBe(3);
    for (let i = 0; i < 3; i++) expect(shots.x[i]).toBeGreaterThan(1000);
    const from = distance(player, { x: shots.x[1]!, y: shots.y[1]! });
    hold(world, {}, 20);
    expect(distance(player, { x: shots.x[1]!, y: shots.y[1]! })).toBeLessThan(from);
    expect([near.harm, far.harm > 0]).toEqual([0, true]);
    hold(world, {}, 80);
    expect(near.harm).toBeGreaterThan(0);
    expect(shots.count).toBe(0);
  });
});

describe('Sinkhole', () => {
  it('draws enemies in, holds bullets, and lets all of it go at once', () => {
    const world = strangeRoom({ leftArm: 'sinkhole' });
    const aimAt = { x: 700, y: 450 };
    const husks = [dummy(world, 780, 450), dummy(world, 620, 450)];
    const gaps = husks.map((husk) => distance(husk, aimAt));
    hold(world, { fire: true, aimAt });
    hold(world, {}, 40);
    expect(world.sinks[0]).toMatchObject({ x: 700, y: 450 });
    for (let k = 0; k < 6; k++) {
      spawnBullet(world.enemyBullets, 620 + k * 20, 350, Math.PI / 2 + k, 200, 5);
    }
    hold(world, {}, 80);
    expect(world.enemyBullets.count).toBe(0);
    expect(world.sinks[0]!.held).toHaveLength(6);
    husks.forEach((husk, k) => expect(distance(husk, aimAt)).toBeLessThan(gaps[k]! / 2));
    expect(husks.map(({ harm }) => harm)).toEqual([0, 0]);
    hold(world, {}, 36);
    expect(world.sinks).toHaveLength(0);
    expect(world.tally.turned).toBe(6);
    for (const husk of husks) {
      expect(husk.harm).toBeGreaterThanOrEqual(12);
      expect(distance(husk, aimAt)).toBeGreaterThan(30);
    }
  });

  it('opens before the cover in its way, and moves no boss', () => {
    const cover = [{ x: 600, y: 300, w: 60, h: 300 }];
    const world = strangeRoom({ leftArm: 'sinkhole' }, { cover });
    const boss = put(world, 'gatekeeper', { x: 520, y: 450 });
    const { x, y } = boss;
    boss.pause = 200;
    hold(world, { fire: true, aimAt: { x: 900, y: 450 } });
    hold(world, {}, 60);
    expect(world.sinks[0]!.x).toBeLessThan(600);
    expect([boss.x, boss.y]).toEqual([x, y]);
  });
});

describe('Borrowed hand', () => {
  it('strikes where you point, over cover and as far off as you like', () => {
    const cover = [{ x: 600, y: 300, w: 60, h: 300 }];
    const world = strangeRoom({ leftArm: 'borrowed-hand' }, { cover });
    const husk = dummy(world, 1100, 450);
    const other = dummy(world, 700, 650);
    spawnBullet(world.enemyBullets, husk.x + 20, husk.y, 0, 0, 5);
    const aimAt = { x: husk.x, y: husk.y };
    hold(world, { fire: true, aimAt });
    hold(world, { aimAt }, 5);
    expect(husk.harm).toBe(0);
    hold(world, { aimAt }, 6);
    expect([husk.harm, other.harm]).toEqual([7, 0]);
    // As a blade does, it takes the bullets there out of the air.
    expect([world.enemyBullets.count, world.tally.cuts]).toEqual([0, 1]);
    expect(world.tally.strange.blows).toBe(1);
    hold(world, {}, 90);
    const { hands } = world.player.strange;
    expect(distance(hands.leftArm, world.player)).toBeLessThan(60);
  });

  it('strikes one blow for each pull, and is no gun', () => {
    const world = strangeRoom({ leftArm: 'borrowed-hand' });
    hold(world, { fire: true, aimAt: { x: 800, y: 450 } }, 120);
    expect(world.tally.strange.blows).toBe(3);
    expect(world.playerBullets.count).toBe(0);
  });
});
