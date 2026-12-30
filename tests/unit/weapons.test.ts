import { describe, expect, it } from 'vitest';
import { tuning } from '../../src/config/tuning';
import { fitPart } from '../../src/sim/build';
import { createBulletStore, spawnBullet, stepBullets } from '../../src/sim/bullets';
import { createEnemy, takePlayerFire, type Enemy } from '../../src/sim/enemies';
import { isOverheated, type HeatSettings } from '../../src/sim/heat';
import { NO_INPUT, type PlayerInput } from '../../src/sim/player';
import { Rng } from '../../src/sim/rng';
import {
  chargeShare,
  createWeapon,
  dropCharges,
  pullTriggers,
  shotDamage,
  type GunSettings,
  type Weapon,
} from '../../src/sim/weapon';
import { statsOf, step, type World } from '../../src/sim/world';
import { degrees, expectAngles, headings, room } from './patternRun';
import { makeWorld } from './worlds';

/** A quiet room with this arm in the left slot. */
function armed(id: string): World {
  const world = makeWorld(1, 0);
  expect(fitPart(world.player.build, 'leftArm', id, world.content)).toBe(true);
  return world;
}

/** The input for aiming 300 px straight right, with the trigger held or not. */
const aimRight = (world: World, fire: boolean): PlayerInput => ({
  ...NO_INPUT,
  aimAt: { x: world.player.x + 300, y: world.player.y },
  fire,
});

describe('the scattergun', () => {
  it('fires eight pellets evenly across 30°, centred on the aim', () => {
    const world = armed('scattergun');
    step(world, aimRight(world, true));
    const shots = world.playerBullets;
    // The left arm sits `spread` above the centre and aims for the aim point.
    const centre = degrees(Math.atan2(world.tuning.arms.spread, 300));
    const expected = Array.from({ length: 8 }, (_, k) => -15 + (k * 30) / 7).map(
      (d) => (centre + d + 360) % 360,
    );
    expectAngles(headings(shots), expected);
    for (let i = 0; i < shots.count; i++) {
      expect([shots.damage[i], shots.range[i], shots.pierce[i]]).toEqual([1, 360, 0]);
    }
  });
});

describe('the beam cutter', () => {
  it('fades out 220 px from the end of its barrel', () => {
    const world = armed('beam-cutter');
    step(world, aimRight(world, true));
    const shots = world.playerBullets;
    expect(shots.count).toBe(1);
    const [startX, startY] = [shots.x[0], shots.y[0]];
    let flown = 0;
    while (shots.count > 0) {
      flown = Math.hypot(shots.x[0] - startX, shots.y[0] - startY);
      step(world, aimRight(world, false));
    }
    expect(flown).toBeCloseTo(220, 9);
  });

  const settings = { ...tuning.enemies, warmupMs: 0 };
  const husk = loadHusk();
  /** Husks at these x, all at y 100, active at once. */
  const husksAt = (...xs: number[]): Enemy[] =>
    xs.map((x, id) => createEnemy(id, husk, { x, y: 100 }, 0, new Rng(1)));

  /** Fires one bullet right along y 100 from x 150, and runs it for `steps` steps. */
  function shoot(enemies: Enemy[], pierce: number, speed: number, steps: number) {
    const bullets = createBulletStore(4);
    spawnBullet(bullets, 150, 100, 0, speed, 2.5, { damage: 1, range: Infinity, pierce });
    let hits = 0;
    for (let k = 0; k < steps; k++) {
      stepBullets(bullets, room());
      hits += takePlayerFire(enemies, bullets, settings).hits;
    }
    return { bullets, hits };
  }

  it('passes through three enemies and is stopped by the fourth, hitting each once', () => {
    const enemies = husksAt(200, 260, 320, 380, 440);
    const { bullets, hits } = shoot(enemies, 3, 600, 40);
    expect(enemies.map((e) => e.harm)).toEqual([1, 1, 1, 1, 0]);
    expect(hits).toBe(4);
    expect(bullets.count).toBe(0);
  });

  it('hits each of two enemies on the same spot once, however long it takes to pass', () => {
    // 1 px a step: the bullet is inside both for about 30 steps.
    const enemies = husksAt(300, 300);
    const { bullets } = shoot(enemies, 3, 60, 200);
    expect(enemies.map((e) => e.harm)).toEqual([1, 1]);
    expect(bullets.count).toBe(1);
    expect([bullets.hits[0], bullets.pierce[0]]).toEqual([2, 1]);
  });

  it('without pierces, hits only the oldest of the enemies it meets', () => {
    const enemies = husksAt(300, 300);
    const { bullets } = shoot(enemies, 0, 600, 40);
    expect(enemies.map((e) => e.harm)).toEqual([1, 0]);
    expect(bullets.count).toBe(0);
  });
});

describe('the charge lance', () => {
  const lance: GunSettings = {
    patternId: 'charge-lance',
    fireRate: 1.5,
    heatPerShot: 30,
    barrelLength: 34,
    charge: { fullMs: 1000, minMs: 150, fullDamage: 10 },
    single: false,
  };
  const cannon: GunSettings = { ...lance, patternId: 'autocannon', heatPerShot: 4, charge: null };
  const heat: HeatSettings = {
    capacity: 100,
    coolRate: 30,
    coolDelayMs: 400,
    lockoutMs: 1500,
    floor: 0,
  };
  const alone = { leftArm: lance, rightArm: null };

  /** Holds the trigger for n steps, checking nothing fires, then lets go. Returns that step's charge. */
  function holdAndRelease(weapon: Weapon, n: number, guns = alone): number {
    for (let k = 0; k < n; k++) expect(pullTriggers(weapon, true, guns, heat).leftArm).toBe(0);
    return pullTriggers(weapon, false, guns, heat).leftArm;
  }

  it('fires nothing while held, and one shot when let go, with damage and heat by its charge', () => {
    const weapon = createWeapon();
    for (let k = 0; k < 30; k++) pullTriggers(weapon, true, alone, heat);
    expect(chargeShare(weapon.guns.leftArm, lance)).toBe(0.5);
    const share = pullTriggers(weapon, false, alone, heat).leftArm;
    expect(share).toBe(0.5);
    expect(weapon.heat.value).toBe(15);
    expect(shotDamage(lance, 1, share)).toBe(5);
    expect(weapon.guns.leftArm.charge).toBe(0);
  });

  it('stops charging at full: full damage and full heat', () => {
    const weapon = createWeapon();
    const share = holdAndRelease(weapon, 120);
    expect(share).toBe(1);
    expect(weapon.heat.value).toBe(30);
    expect(shotDamage(lance, 1, share)).toBe(10);
  });

  it('fires nothing when let go before minMs, and does least damage at minMs', () => {
    const weapon = createWeapon();
    // 150 ms is 9 steps.
    expect(holdAndRelease(weapon, 8)).toBe(0);
    expect(weapon.heat.value).toBe(0);
    const share = holdAndRelease(weapon, 9);
    expect(share).toBeCloseTo(0.15, 12);
    expect(shotDamage(lance, 1, share)).toBe(2);
    expect(weapon.heat.value).toBeCloseTo(4.5, 12);
  });

  it('waits out the fire rate before charging again', () => {
    const weapon = createWeapon();
    holdAndRelease(weapon, 60);
    // 1.5 shots a second is 40 steps apart, counting the step it fired.
    for (let k = 0; k < 39; k++) pullTriggers(weapon, true, alone, heat);
    expect(weapon.guns.leftArm.charge).toBe(0);
    pullTriggers(weapon, true, alone, heat);
    expect(weapon.guns.leftArm.charge).toBe(1);
  });

  it('loses its charge to an overheat', () => {
    const weapon = createWeapon();
    const both = { leftArm: lance, rightArm: cannon };
    // The autocannon's first shot overheats the arms.
    weapon.heat.value = 98;
    for (let k = 0; k < 10; k++) pullTriggers(weapon, true, both, heat);
    expect(isOverheated(weapon.heat)).toBe(true);
    expect(weapon.guns.leftArm.charge).toBe(0);
    expect(pullTriggers(weapon, false, both, heat).leftArm).toBe(0);
  });

  it('drops its charge without firing when the mech goes down', () => {
    const weapon = createWeapon();
    for (let k = 0; k < 30; k++) pullTriggers(weapon, true, alone, heat);
    dropCharges(weapon);
    expect(pullTriggers(weapon, false, alone, heat).leftArm).toBe(0);
  });

  it('fires one bolt in the world when let go, with full damage after a full charge', () => {
    const world = armed('charge-lance');
    for (let k = 0; k < 60; k++) step(world, aimRight(world, true));
    expect(world.playerBullets.count).toBe(0);
    step(world, aimRight(world, false));
    expect(world.playerBullets.count).toBe(1);
    expect(world.playerBullets.damage[0]).toBe(14);
    // The lance's heat load of 6 is the floor, and the shot adds 30.
    expect(statsOf(world).heat.floor).toBe(6);
    expect(world.player.weapon.heat.value).toBe(36);
  });

  it('leaves plain arms with a charge of 1 and their pattern damage', () => {
    const weapon = createWeapon();
    const share = pullTriggers(weapon, true, { leftArm: cannon, rightArm: null }, heat).leftArm;
    expect(share).toBe(1);
    expect(shotDamage(cannon, 3, share)).toBe(3);
    expect(chargeShare(weapon.guns.leftArm, cannon)).toBe(0);
  });
});

function loadHusk() {
  return makeWorld(1, 0).content.enemies.get('husk')!;
}
