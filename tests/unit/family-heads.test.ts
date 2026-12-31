import { describe, expect, it } from 'vitest';
import type { Build } from '../../src/sim/build';
import { spawnBullet } from '../../src/sim/bullets';
import type { Enemy } from '../../src/sim/enemy';
import { NO_INPUT } from '../../src/sim/player';
import { step, type World } from '../../src/sim/world';
import { addTarget, fitted, hold, rest, right } from './shootingRange';

/** What the heads for a kind of arm do, each as its words say. */

/** A quiet room without cover, and a mech with these parts, one arm and nothing on its back. */
function range(parts: Partial<Build>): World {
  const world = fitted({ rightArm: null, back: null, ...parts });
  world.arena = { ...world.arena, cover: [] };
  return world;
}

/** Has an enemy about to fire: its shot is half a second away. */
function aboutToFire(enemy: Enemy): Enemy {
  const [attack] = enemy.def.attacks;
  Object.assign(enemy, { def: { ...enemy.def, attacks: [{ ...attack, cooldownMs: 500 }] } });
  return enemy;
}

describe('the laser sight', () => {
  it('has a beam arm aim itself at the nearest enemy in reach, while the trigger is held', () => {
    const world = range({ leftArm: 'beam-cutter', head: 'laser-sight' });
    const above = addTarget(world, 0, 500, -150);
    const farther = addTarget(world, 0, 500, 190);
    rest(world, 60);
    expect(above.harm).toBe(0);
    // You point right, where there is nothing.
    hold(world, 60);
    expect(above.harm).toBeGreaterThan(0);
    expect(farther.harm).toBe(0);
  });

  it('leaves it to you with nothing in reach, and leaves other arms alone', () => {
    const world = range({ leftArm: 'beam-cutter', head: 'laser-sight' });
    const far = addTarget(world, 0, 500, -480);
    far.y = world.player.y - 700;
    hold(world, 5);
    expect(Math.abs(world.player.weapon.guns.leftArm.shotAngle)).toBeLessThan(0.2);
    const gun = range({ leftArm: 'autocannon', head: 'laser-sight' });
    addTarget(gun, 0, 500, -150);
    hold(gun, 5);
    expect(Math.abs(gun.player.weapon.guns.leftArm.shotAngle)).toBeLessThan(0.2);
  });

  it('with Cold read, picks out whoever is about to fire', () => {
    const world = range({ leftArm: 'beam-cutter', head: 'laser-sight^coldread' });
    const near = addTarget(world, 0, 500, -70);
    aboutToFire(addTarget(world, 0, 500, 100));
    hold(world, 3);
    expect(world.player.weapon.guns.leftArm.shotAngle).toBeCloseTo(Math.PI / 2, 0);
    expect(near.harm).toBe(0);
  });

  it('with Two minds, gives each beam arm a target of its own', () => {
    const angles = (head: string): number[] => {
      const world = range({ leftArm: 'beam-cutter', rightArm: 'beam-cutter', head });
      addTarget(world, 0, 500, -150);
      addTarget(world, 0, 500, 180);
      hold(world, 5);
      const { leftArm, rightArm } = world.player.weapon.guns;
      return [Math.sign(leftArm.shotAngle), Math.sign(rightArm.shotAngle)];
    };
    expect(angles('laser-sight')).toEqual([-1, -1]);
    expect(angles('laser-sight^twominds').sort()).toEqual([-1, 1]);
  });
});

describe('the fire director', () => {
  /** The angle from the mech to an enemy, against that of a bullet's flight. */
  const flying = (world: World, enemy: Enemy): boolean => {
    const { playerBullets: store, player } = world;
    for (let i = 0; i < store.count; i++) {
      if (store.homing[i] === 0) continue;
      return store.vy[i] * (enemy.y - player.y) > 0 && Math.abs(store.vy[i]) > 1;
    }
    return false;
  };

  it('sends missiles after the last thing another arm has hit, wherever you point', () => {
    const world = range({
      ...{ leftArm: 'missile-pod', rightArm: 'spotter-drone' },
      head: 'fire-director',
    });
    // The drone hits the one above by itself. You point right, past another.
    const above = addTarget(world, 0, 5000, -160);
    const ahead = addTarget(world, 260, 5000);
    for (let i = 0; i < 200 && !flying(world, above); i++) hold(world, 1);
    expect(flying(world, above)).toBe(true);
    // Those already on their way have no mark to go by.
    hold(world, 60);
    const before = ahead.harm;
    hold(world, 200);
    expect(ahead.harm).toBe(before);
    expect(above.harm).toBeGreaterThan(10);
  });

  it('drops shells on it too, though it is farther than they go', () => {
    const world = range({
      ...{ leftArm: 'siege-mortar', rightArm: 'spotter-drone' },
      head: 'fire-director',
    });
    const above = addTarget(world, 0, 5000, -170);
    rest(world, 60);
    expect(above.harm).toBeGreaterThan(0);
    for (let i = 0; i < 200 && world.shells.length === 0; i++) hold(world, 1);
    expect(world.shells[0]!.y1).toBeCloseTo(above.y, -1);
  });

  it.each([
    ['a mortar’s shell', { rightArm: 'siege-mortar' }],
    ['what bursts from one', { rightArm: 'siege-mortar^cluster' }],
    ['a thrown point', { rightArm: 'sinkhole' }],
    ['an echo', { rightArm: 'echo-carbine' }],
    ['a shield’s ram', { rightArm: 'bulwark-shield^ram', legs: 'sprint-legs' }],
  ])('goes by the hit of %s as well', (name, parts) => {
    const world = range({ leftArm: 'missile-pod', head: 'fire-director', ...parts });
    world.player.weapon.guns.leftArm.reload = 1e9;
    const target = addTarget(world, 70, 5000);
    let hurt = 0;
    let marked = 0;
    for (let i = 0; i < 400; i++) {
      const { harm } = target;
      Object.assign(target, { x: world.player.x + 70, y: world.player.y });
      world.player.weapon.heat.value = 0;
      const dash = name.includes('ram') && i % 60 === 0;
      const keys = { dash, moveX: dash ? 1 : 0, aimAt: { x: target.x, y: target.y } };
      step(world, right(world, i % 90 < 80, keys));
      if (target.harm === harm) continue;
      hurt += 1;
      if (world.player.gear.hits.rightArm?.tick === world.tick - 1) marked += 1;
    }
    expect(hurt).toBeGreaterThan(1);
    expect(marked).toBe(hurt);
  });

  it('with Relay, passes the mark on when the marked one goes down', () => {
    const world = range({
      ...{ leftArm: 'missile-pod', rightArm: 'spotter-drone' },
      head: 'fire-director^relay',
    });
    const first = addTarget(world, 0, 3, -160);
    const next = addTarget(world, 60, 900, -300);
    for (let i = 0; i < 300 && world.tally.kills === 0; i++) rest(world, 1);
    expect(world.enemies).not.toContain(first);
    expect(Object.values(world.player.gear.hits).some((mark) => mark?.id === next.id)).toBe(true);
    expect(world.tally.moments.relay).toBe(1);
  });

  it('with Danger close, has what bursts near you clear the bullets there', () => {
    const world = range({ leftArm: 'missile-pod', head: 'fire-director^dangerclose' });
    addTarget(world, 110, 5000);
    const { x, y } = world.player;
    spawnBullet(world.enemyBullets, x + 100, y - 50, 0, 0, 4);
    spawnBullet(world.enemyBullets, x + 400, y - 50, 0, 0, 4);
    hold(world, 90);
    expect(world.enemyBullets.count).toBe(1);
  });
});

describe('the near sight', () => {
  it('has a blade strike by itself at what comes in reach', () => {
    const world = range({ leftArm: 'arc-blade', head: 'near-sight' });
    const behind = addTarget(world, -60, 500);
    rest(world, 40);
    expect(behind.harm).toBeGreaterThan(0);
    const far = range({ leftArm: 'arc-blade', head: 'near-sight' });
    addTarget(far, -200, 500);
    rest(far, 40);
    expect(far.tally.sweeps).toBe(0);
  });

  it('with Reflex, strikes at enemy bullets as well', () => {
    const cut = (head: string): number => {
      const world = range({ leftArm: 'arc-blade', head });
      const { x, y } = world.player;
      spawnBullet(world.enemyBullets, x - 160, y, 0, 180, 4);
      rest(world, 60);
      return world.tally.cuts;
    };
    expect(cut('near-sight')).toBe(0);
    expect(cut('near-sight^reflex')).toBe(1);
  });

  it('with Follow up, turns your other arm on what it struck, for a moment', () => {
    const world = range({
      ...{ leftArm: 'arc-blade', rightArm: 'autocannon' },
      head: 'near-sight^followup',
    });
    addTarget(world, -60, 5000);
    // The trigger is never held.
    for (let i = 0; i < 40; i++) step(world, { ...NO_INPUT, aimAt: right(world, false).aimAt });
    expect(world.tally.armShots.rightArm).toBeGreaterThan(3);
    expect(Math.abs(world.player.weapon.guns.rightArm.shotAngle)).toBeGreaterThan(2);
  });
});

describe('the pyrometer', () => {
  const widest = (world: World): number => {
    const { playerBullets } = world;
    return Math.max(0, ...playerBullets.radius.slice(0, playerBullets.count));
  };

  it('makes shots larger the hotter you run, and has them go through near the limit', () => {
    const sizes = [0, 0.5, 0.7, 0.92].map((share) => {
      const world = range({ leftArm: 'autocannon', head: 'pyrometer' });
      const { heat } = world.player.weapon;
      hold(world, 1);
      world.playerBullets.count = 0;
      const full = 100;
      for (let i = 0; i < 20 && world.playerBullets.count === 0; i++) {
        heat.value = share * full;
        hold(world, 1);
      }
      return { size: widest(world), pierce: world.playerBullets.pierce[0] };
    });
    for (let i = 1; i < sizes.length; i++) expect(sizes[i].size).toBeGreaterThan(sizes[i - 1].size);
    expect(sizes[2].pierce).toBe(0);
    expect(sizes[3].pierce).toBeGreaterThan(0);
  });

  it('with White heat, a kill near the limit gives back a dash', () => {
    const spent = (share: number): number => {
      const world = range({ leftArm: 'autocannon', head: 'pyrometer^whiteheat' });
      addTarget(world, 80, 1);
      step(world, right(world, false, { dash: true, moveY: 0, moveX: -1 }));
      for (let i = 0; i < 40 && world.tally.kills === 0; i++) {
        world.player.weapon.heat.value = 100 * share;
        hold(world, 1);
      }
      expect(world.tally.kills).toBe(1);
      return world.player.dash.spent;
    };
    expect(spent(0.92)).toBe(0);
    expect(spent(0.2)).toBe(1);
  });

  it('with Bloom, cooling right down lets the heat out as a ring', () => {
    const world = range({ leftArm: 'autocannon', head: 'pyrometer^bloom' });
    const near = addTarget(world, 100, 500);
    const { x, y } = world.player;
    spawnBullet(world.enemyBullets, x, y - 90, 0, 0, 4);
    world.player.weapon.heat.value = 90;
    rest(world, 5);
    expect(near.harm).toBe(0);
    rest(world, 600);
    expect(near.harm).toBeGreaterThan(5);
    expect(world.enemyBullets.count).toBe(0);
    expect(world.tally.moments.bloom).toBe(1);
  });
});
