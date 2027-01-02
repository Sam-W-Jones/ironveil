import { describe, expect, it } from 'vitest';
import { spawnBullet } from '../../src/sim/bullets';
import { statsOf, type World } from '../../src/sim/world';
import { distance, put } from './foes';
import { dummy, hold, strangeRoom } from './strangeFit';

/** The strange arms: what each says it does, it does. */

describe('Orrery', () => {
  const aimAt = { x: 1100, y: 450 };

  /** How far each shot that circles is from you. */
  const rings = ({ player, playerBullets: shots }: World): number[] =>
    Array.from({ length: shots.count }, (_, i) => i)
      .filter((i) => shots.orbit[i]! > 0)
      .map((i) => distance(player, { x: shots.x[i]!, y: shots.y[i]! }));

  it('sends its first shot where you point, and every third one until the ring is full', () => {
    const world = strangeRoom({ leftArm: 'orrery' });
    const target = dummy(world, 560, 450);
    hold(world, { fire: true, aimAt: target });
    expect([world.playerBullets.count, rings(world).length]).toEqual([1, 0]);
    hold(world, { fire: true, aimAt: target }, 60);
    expect(target.harm).toBeGreaterThan(0);
    const fired = world.tally.shots;
    expect(rings(world)).toHaveLength(fired - Math.ceil(fired / 3));
    // A click sends one as well, however soon after the last.
    hold(world, { aimAt: target }, 1);
    const { harm } = target;
    hold(world, { fire: true, aimAt: target }, 1);
    hold(world, { aimAt: target }, 11);
    hold(world, { fire: true, aimAt: target }, 1);
    expect(world.tally.shots).toBeGreaterThan(fired);
    hold(world, { aimAt: target }, 30);
    expect(target.harm).toBeGreaterThan(harm);
  });

  it('keeps the others round you, more and more of them, wherever you go', () => {
    const world = strangeRoom({ leftArm: 'orrery' });
    const { player, playerBullets: shots } = world;
    hold(world, { fire: true, aimAt }, 40);
    const early = rings(world).length;
    expect(early).toBeGreaterThan(1);
    hold(world, { fire: true, aimAt, moveX: 1 }, 60);
    expect(rings(world).length).toBeGreaterThan(early);
    const { radius, ringGap } = statsOf(world).guns.leftArm!.orbit!;
    for (const far of rings(world)) expect(far).toBeLessThan(radius + 2 * ringGap + 1);
    // They go through cover on their rings, and are at them from all sides.
    const sides = new Set(
      Array.from({ length: shots.count }, (_, i) => i)
        .filter((i) => shots.orbit[i]! > 0)
        .map((i) => (shots.x[i]! > player.x ? 1 : -1)),
    );
    expect(sides.size).toBe(2);
  });

  it('cuts what they touch, again and again, and eats the bullets that meet them', () => {
    const world = strangeRoom({ leftArm: 'orrery' });
    const husk = dummy(world, 300, 504);
    hold(world, { fire: true, aimAt }, 100);
    const once = husk.harm;
    expect(once).toBeGreaterThan(4);
    hold(world, { fire: true, aimAt }, 60);
    expect(husk.harm).toBeGreaterThan(once);
    for (let k = 0; k < 8; k++) {
      spawnBullet(world.enemyBullets, world.player.x - 54, 450, 0, 0, 5);
    }
    hold(world, { fire: true, aimAt }, 60);
    expect(world.tally.eaten).toBeGreaterThan(0);
  });

  it('once the ring is full, sends the oldest where you point with each new one, and keeps the ring', () => {
    const world = strangeRoom({ leftArm: 'orrery' });
    const { most } = statsOf(world).guns.leftArm!.orbit!;
    const target = dummy(world, 900, 450);
    for (let k = 0; k < 60 * 6; k++) {
      world.player.weapon.heat.value = 0;
      hold(world, { fire: true, aimAt: target });
    }
    expect(rings(world)).toHaveLength(most);
    // Five a second, from the moment there were ten.
    expect(target.harm).toBeGreaterThan(2 * 14);
  });

  it('lets those left go one after another once the trigger is free', () => {
    const world = strangeRoom({ leftArm: 'orrery' });
    const target = dummy(world, 900, 450);
    hold(world, { fire: true, aimAt: target }, 100);
    const kept = rings(world).length;
    expect(kept).toBeGreaterThan(3);
    hold(world, { aimAt: target }, 4);
    const now = rings(world).length;
    expect(now).toBeLessThan(kept);
    expect(now).toBeGreaterThan(kept - 3);
    hold(world, { aimAt: target }, 120);
    // Every one there was has gone there in the end.
    expect(target.harm).toBe(world.tally.shots * 2);
    expect([world.tally.strange.orbitsLetGo, world.playerBullets.count]).toEqual([kept, 0]);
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
