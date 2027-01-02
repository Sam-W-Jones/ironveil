import { describe, expect, it } from 'vitest';
import { pipsLeft } from '../../src/sim/armour';
import type { Build } from '../../src/sim/build';
import { spawnBullet } from '../../src/sim/bullets';
import { dashShare } from '../../src/sim/dash';
import { isOverheated } from '../../src/sim/heat';
import { statsOf, type World } from '../../src/sim/world';
import { kill, put } from './foes';
import { dummy, hold, strangeRoom } from './strangeFit';

/** What upgrades do to how arms fire and heat up, with the arms that fire nothing as well. */

const aimAt = { x: 1000, y: 450 };

/** Lets the arms work with no heat to stop them. */
function cool({ player }: World): void {
  player.weapon.heat.value = 0;
  player.weapon.heat.lockAge = null;
}

describe('a flashpoint', () => {
  const cases: [string, Partial<Build>, (world: World) => void][] = [
    [
      'a saw on something',
      { leftArm: 'rip-saw', rightArm: 'rip-saw' },
      (world) => dummy(world, 350, 450),
    ],
    [
      'a weight',
      { leftArm: 'wrecking-ball', rightArm: 'wrecking-ball' },
      (world) => dummy(world, 350, 450),
    ],
    ['a raised shield', { leftArm: 'bulwark-shield' }, () => {}],
    ['a skate', { legs: 'hover-legs^skate' }, () => {}],
    ['a gun', { leftArm: 'autocannon', rightArm: 'autocannon' }, () => {}],
  ];

  it.each(cases)('bursts each time the heat of %s locks your arms', (name, parts, set) => {
    const world = strangeRoom({ core: 'fission-core^flashpoint', ...parts });
    set(world);
    let locks = 0;
    let was = false;
    for (let k = 0; k < 60 * 40; k++) {
      const { x, y } = world.player;
      for (const enemy of world.enemies) Object.assign(enemy, { x: x + 50, y });
      if (name.includes('shield') && k % 4 === 0) {
        spawnBullet(world.enemyBullets, x + 120, y, Math.PI, 300, 4);
      }
      const skates = name.includes('skate') && { dash: k % 60 === 0, dashHeld: true };
      const moveX = !skates ? 0 : x > 600 ? -1 : 1;
      hold(world, { fire: true, aimAt: { x: x + 60, y }, moveX, ...skates });
      const locked = isOverheated(world.player.weapon.heat);
      if (locked && !was) locks += 1;
      was = locked;
    }
    expect(locks).toBeGreaterThan(0);
    expect(world.tally.blasts).toBe(locks);
  });
});

describe('what changes how fast your arms fire', () => {
  /** The damage a second to what stands in reach, with the trigger held for good. */
  function harmOf(parts: Partial<Build>, heat = 0): number {
    const world = strangeRoom(parts);
    const target = dummy(world, 360, 450);
    Object.assign(target, { def: { ...target.def, health: 1e9 } });
    for (let k = 0; k < 60 * 12; k++) {
      Object.assign(target, { x: world.player.x + 60, y: 450 });
      cool(world);
      world.player.weapon.heat.value = heat;
      hold(world, { fire: true, aimAt: { x: target.x, y: 450 } });
    }
    return target.harm / 12;
  }
  const arms = ['arc-blade', 'rip-saw', 'wrecking-ball'];

  it.each(arms)('changes a %s too: Redline halves it at the limit', (leftArm) => {
    const parts = { core: 'overclocked-core^redline', leftArm };
    expect(harmOf(parts, 1e6) / harmOf(parts)).toBeCloseTo(0.5, 1);
  });

  it.each(arms)('and Planted doubles it while you stand', (leftArm) => {
    const share =
      harmOf({ legs: 'siege-legs^planted', leftArm }) / harmOf({ legs: 'siege-legs', leftArm });
    expect(share).toBeGreaterThan(1.9);
  });

  it.each(arms)('and Strafing run makes the most of a dash with it', (leftArm) => {
    /** One spacing of the dashes alone may fall in with the arm's own beat, so it takes several. */
    const inDash = (back: string): number => {
      let harm = 0;
      for (const every of [16, 17, 18, 19, 20]) {
        const world = strangeRoom({ legs: 'hover-legs', leftArm, back });
        const target = dummy(world, 360, 450);
        Object.assign(target, { def: { ...target.def, health: 1e9 } });
        for (let k = 0; k < 60 * 12; k++) {
          const { x, y, dash } = world.player;
          Object.assign(target, { x: x + 60, y });
          cool(world);
          dash.spent = 0;
          const before = target.harm;
          const moveX = k % (2 * every) < every ? 1 : -1;
          hold(world, { fire: true, aimAt: { x: x + 60, y }, dash: k % every === 0, moveX });
          if (dashShare(dash, statsOf(world).dash) > 0) harm += target.harm - before;
        }
      }
      return harm;
    };
    expect(inDash('vector-jets^strafingrun')).toBeGreaterThan(inDash('vector-jets') * 1.4);
  });
});

describe('Sync', () => {
  /** Holds the trigger with two guns under a cross feed and shots coming in, and gives the world. */
  function feed(leftArm: string, back: string): World {
    const world = strangeRoom({ leftArm, rightArm: 'autocannon', back });
    for (let k = 0; k < 60 * 8; k++) {
      cool(world);
      if (k % 5 === 0) spawnBullet(world.enemyBullets, world.player.x + 200, 450, Math.PI, 300, 4);
      hold(world, { fire: true, aimAt });
    }
    return world;
  }

  it('leaves the barrels turning, so that Grindstone still grinds', () => {
    const plain = feed('rotary-cannon^grindstone', 'cross-feed');
    const synced = feed('rotary-cannon^grindstone', 'cross-feed^sync');
    expect(plain.tally.ground).toBeGreaterThan(50);
    expect(synced.tally.ground).toBe(plain.tally.ground);
    const { leftArm, rightArm } = synced.player.weapon.guns;
    expect(leftArm.sinceShot).toBe(rightArm.sinceShot);
  });

  it('leaves Walking fire getting faster', () => {
    const steady = feed('autocannon', 'cross-feed^sync').tally.shots;
    const walking = feed('autocannon^walkingfire', 'cross-feed^sync');
    expect(walking.tally.shots).toBeGreaterThan(steady * 1.2);
    const { leftArm, rightArm } = walking.player.weapon.guns;
    expect(leftArm.sinceShot).toBe(rightArm.sinceShot);
  });
});

describe('Rebuild', () => {
  it('counts what came by itself, and not what another has called in', () => {
    const killed = (owner: number | null): number => {
      const world = strangeRoom({ core: 'bastion-core^rebuild' });
      world.player.armour.lost = 2;
      for (let k = 0; k < 6; k++) {
        const enemy = put(world, 'husk', { x: 500 + 60 * k, y: 200 }, { idle: -1e9 });
        Object.assign(enemy, { owner });
        kill(enemy);
      }
      hold(world, {}, 2);
      expect(world.tally.kills).toBe(6);
      return pipsLeft(world.player.armour, statsOf(world).armour);
    };
    expect(killed(null)).toBe(killed(4) + 1);
  });
});
