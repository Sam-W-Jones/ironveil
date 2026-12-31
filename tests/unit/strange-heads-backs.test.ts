import { describe, expect, it } from 'vitest';
import { spawnBullet } from '../../src/sim/bullets';
import { abilitiesOf } from '../../src/sim/abilities';
import { statsOf } from '../../src/sim/world';
import { distance, put } from './foes';
import { dummy, hold, strangeRoom } from './strangeFit';

/** The strange heads and back parts: what each says it does, it does. */

describe('Intake', () => {
  const aimAt = { x: 900, y: 450 };

  it('takes in the bullets in front of you while you hold your fire, and no others', () => {
    const world = strangeRoom({ head: 'intake', leftArm: 'autocannon' });
    world.invulnerable = false;
    spawnBullet(world.enemyBullets, 600, 450, Math.PI, 400, 5);
    spawnBullet(world.enemyBullets, 250, 450, Math.PI, 100, 5);
    hold(world, { aimAt }, 60);
    expect(world.player.strange.intake.held).toHaveLength(1);
    expect([world.enemyBullets.count, world.tally.playerHits]).toEqual([1, 0]);
  });

  it('gives them back when you fire, as yours, and takes in none meanwhile', () => {
    const world = strangeRoom({ head: 'intake' });
    for (let k = 0; k < 5; k++) spawnBullet(world.enemyBullets, 370, 440 + 5 * k, 0, 0, 5);
    hold(world, { aimAt }, 1);
    expect(world.player.strange.intake.held).toHaveLength(5);
    const husk = dummy(world, 600, 450);
    hold(world, { fire: true, aimAt }, 60);
    expect(world.player.strange.intake.held).toHaveLength(0);
    expect(world.tally.turned).toBe(5);
    expect(husk.harm).toBeGreaterThanOrEqual(4);
    spawnBullet(world.enemyBullets, 370, 450, 0, 0, 5);
    hold(world, { fire: true, aimAt }, 5);
    expect(world.enemyBullets.count).toBe(1);
  });

  it('holds only so many', () => {
    const world = strangeRoom({ head: 'intake' });
    for (let k = 0; k < 40; k++) spawnBullet(world.enemyBullets, 360, 450, 0, 0, 5);
    hold(world, { aimAt }, 5);
    const { holds } = statsOf(world).intake!;
    expect(world.player.strange.intake.held).toHaveLength(holds);
    expect(world.enemyBullets.count).toBe(40 - holds);
  });
});

describe('Afterthought', () => {
  it('turns your bullets to where you point now, wherever that was when you fired', () => {
    const hits = ['afterthought', null].map((head) => {
      const world = strangeRoom({ head, leftArm: 'autocannon' });
      const husk = dummy(world, 700, 700);
      hold(world, { fire: true, aimAt: { x: 900, y: 450 } });
      hold(world, { aimAt: { x: 700, y: 700 } }, 90);
      return husk.harm;
    });
    expect(hits).toEqual([1, 0]);
  });

  it('does not keep them going round a place on the floor for ever', () => {
    const world = strangeRoom({ head: 'afterthought', leftArm: 'autocannon' });
    const most = (seconds: number): number => {
      hold(world, { fire: true, aimAt: { x: 800, y: 450 } }, 60 * seconds);
      return world.playerBullets.count;
    };
    expect(most(5)).toBeGreaterThan(5);
    expect(most(10)).toBeLessThan(40);
    hold(world, { aimAt: { x: 800, y: 450 } }, 240);
    expect(world.playerBullets.count).toBe(0);
  });
});

describe('Opposite number', () => {
  it('stands over against you in the room, and goes where you go', () => {
    const world = strangeRoom({ back: 'opposite-number' });
    hold(world, {}, 1);
    const [double] = world.player.strange.doubles;
    expect(double).toMatchObject({ x: 900, y: 450 });
    hold(world, { moveX: 1, moveY: -1 }, 40);
    const { player } = world;
    expect(double!.x).toBeCloseTo(1200 - player.x, 6);
    expect(double!.y).toBeCloseTo(900 - player.y, 6);
  });

  it('keeps out of cover, and goes back to its place past it', () => {
    const cover = [{ x: 860, y: 400, w: 80, h: 200 }];
    const world = strangeRoom({ back: 'opposite-number' }, { cover });
    hold(world, {}, 1);
    const [double] = world.player.strange.doubles;
    expect(double!.x >= 940 + 14 || double!.x <= 860 - 14).toBe(true);
    hold(world, { moveY: 1 }, 120);
    hold(world, {}, 60);
    expect(double!.y).toBeCloseTo(900 - world.player.y, 6);
  });

  it('fires when you do, at where you point, from its own place', () => {
    const world = strangeRoom({ back: 'opposite-number', leftArm: 'autocannon' });
    const husk = dummy(world, 600, 650);
    hold(world, { fire: true, aimAt: husk });
    expect(world.playerBullets.count).toBe(2);
    expect(world.playerBullets.x[1]).toBeGreaterThan(800);
    hold(world, {}, 60);
    expect(husk.harm).toBeCloseTo(1.6, 9);
  });

  it('sweeps your blade too, and one enemy is cut once', () => {
    const world = strangeRoom({ back: 'opposite-number', leftArm: 'arc-blade' });
    const [mine, its] = [dummy(world, 360, 450), dummy(world, 840, 450)];
    hold(world, { fire: true, aimAt: { x: 600, y: 450 } });
    hold(world, {}, 10);
    expect([mine.harm, its.harm]).toEqual([6, 6 * 0.6]);
  });

  it('can be hit, and its hits come off your armour', () => {
    const world = strangeRoom({ back: 'opposite-number' });
    hold(world, {}, 1);
    world.invulnerable = false;
    spawnBullet(world.enemyBullets, 960, 450, Math.PI, 300, 5);
    hold(world, {}, 30);
    expect([world.tally.playerHits, world.player.armour.lost]).toEqual([1, 1]);
  });
});

describe('Exchange', () => {
  it('puts you where the enemy you point at is, and it where you were', () => {
    const world = strangeRoom({ back: 'exchange' });
    const husk = put(world, 'husk', { x: 800, y: 300 }, { idle: 0 });
    put(world, 'husk', { x: 500, y: 700 });
    hold(world, { aimAt: { x: 820, y: 320 }, ability: true });
    const { player } = world;
    expect(distance(player, { x: 800, y: 300 })).toBeLessThan(4);
    expect(distance(husk, { x: 300, y: 450 })).toBeLessThan(4);
    // Nothing hits you yet, and it stands there.
    world.invulnerable = false;
    spawnBullet(world.enemyBullets, player.x, player.y, 0, 0, 5);
    hold(world, {}, 5);
    expect(world.tally.playerHits).toBe(0);
    expect(distance(husk, { x: 300, y: 450 })).toBeLessThan(4);
    expect(abilitiesOf(player, statsOf(world))[0]).toMatchObject({ kind: 'exchange' });
  });

  it('is not used up with no enemy there, and then waits for its recharge', () => {
    const world = strangeRoom({ back: 'exchange' });
    hold(world, { aimAt: { x: 800, y: 300 }, ability: true });
    expect(world.tally.strange.exchanges).toBe(0);
    put(world, 'husk', { x: 800, y: 300 });
    for (let k = 0; k < 2; k++) hold(world, { aimAt: { x: 800, y: 300 }, ability: true }, 2);
    expect(world.tally.strange.exchanges).toBe(1);
  });

  it('comes out on the far side of a boss, which stays', () => {
    const world = strangeRoom({ back: 'exchange' });
    const boss = put(world, 'gatekeeper', { x: 600, y: 450 });
    boss.age = 10_000;
    hold(world, { aimAt: { x: 600, y: 450 }, ability: true });
    expect(distance(boss, { x: 600, y: 450 })).toBeLessThan(4);
    expect(distance(world.player, { x: 900, y: 450 })).toBeLessThan(8);
  });
});
