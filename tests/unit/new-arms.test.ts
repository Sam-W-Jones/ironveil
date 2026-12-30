import { describe, expect, it } from 'vitest';
import type { PartDef } from '../../src/data/schemas';
import { buildArena } from '../../src/sim/arena';
import { spawnBullet } from '../../src/sim/bullets';
import { isOverheated } from '../../src/sim/heat';
import { NO_INPUT } from '../../src/sim/player';
import { fireRateNow } from '../../src/sim/weapon';
import { statsOf, step, type World } from '../../src/sim/world';
import { addTarget, fitted, hold, rest, right } from './shootingRange';

/** The arms of Phase 4: each working, and each offline. */

type Arm = Extract<PartDef, { slot: 'arm' }>;
const armOf = (world: World, id: string) => world.content.parts.get(id) as Arm;
const gun = (world: World) => world.player.weapon.guns.leftArm;
const offline = (world: World): void => {
  world.player.armour.offline.leftArm = true;
};
/** The heat now, which stays below the limit in these tests unless they say so. */
const heat = (world: World): number => world.player.weapon.heat.value;
/** An enemy bullet this far to the right of the mech, flying at it. */
function shootAt(world: World, distance: number, angleDeg = 0, speed = 240): void {
  const { x, y } = world.player;
  const angle = (angleDeg * Math.PI) / 180;
  const from = { x: x + Math.cos(angle) * distance, y: y + Math.sin(angle) * distance };
  spawnBullet(world.enemyBullets, from.x, from.y, angle + Math.PI, speed, 5);
}

describe('the rotary cannon', () => {
  it('fires faster the longer the trigger is held, up to its full rate', () => {
    const world = fitted({ leftArm: 'rotary-cannon' });
    // Room for all three seconds of it.
    Object.assign(world.content.parts.get('fission-core')!, { heatCapacity: 1e6 });
    const shots: number[] = [];
    for (let half = 0; half < 6; half++) {
      const before = world.tally.shots;
      hold(world, 30);
      shots.push(world.tally.shots - before);
    }
    const { fireRate, spinUpMs } = armOf(world, 'rotary-cannon');
    expect(spinUpMs).toBe(1200);
    expect(shots[0]).toBeLessThan(shots[1]!);
    expect(shots[1]).toBeLessThan(shots[3]!);
    expect(shots[5]).toBe(fireRate / 2);
    expect(gun(world).spin).toBe(1);
  });

  it('starts at a share of its rate, and slows again once let go', () => {
    const world = fitted({ leftArm: 'rotary-cannon' });
    const settings = statsOf(world).guns.leftArm!;
    const { spinStartShare, spinDownMs } = world.tuning.parts;
    expect(fireRateNow(settings, 0)).toBeCloseTo(settings.fireRate * spinStartShare);
    expect(fireRateNow(settings, 1)).toBeCloseTo(settings.fireRate);
    hold(world, 36);
    expect(gun(world).spin).toBeCloseTo(0.5);
    rest(world, Math.ceil((spinDownMs / 1000) * 60) / 2);
    expect(gun(world).spin).toBeCloseTo(0);
  });

  it('slows during an overheat, however long the trigger is held', () => {
    const world = fitted({ leftArm: 'rotary-cannon' });
    for (let i = 0; i < 600 && !isOverheated(world.player.weapon.heat); i++) hold(world, 1);
    const { spin } = gun(world);
    hold(world, 10);
    expect(gun(world).spin).toBeLessThan(spin);
  });

  it('offline, fires at the weak rate with no spin at all', () => {
    const world = fitted({ leftArm: 'rotary-cannon' });
    offline(world);
    hold(world, 120);
    expect(world.tally.shots).toBe(2 * world.tuning.offline.armFireRate);
    expect(gun(world).spin).toBe(0);
  });
});

describe('the missile pod', () => {
  it('fires a volley that finds an enemy well to the side of the aim', () => {
    const world = fitted({ leftArm: 'missile-pod' });
    addTarget(world, 200, 8, 110);
    step(world, right(world, true));
    expect(world.playerBullets.count).toBe(4);
    rest(world, 150);
    expect(world.tally.kills).toBe(1);
  });

  it('gives up after a while with nothing to hit', () => {
    const world = fitted({ leftArm: 'missile-pod' });
    const { lifeMs } = world.content.patterns.get('missile-pod')!;
    step(world, right(world, true));
    expect(world.playerBullets.count).toBe(4);
    rest(world, Math.ceil((lifeMs! / 1000) * 60) + 2);
    expect(world.playerBullets.count).toBe(0);
  });

  it('offline, fires one missile a shot', () => {
    const world = fitted({ leftArm: 'missile-pod' });
    offline(world);
    step(world, right(world, true));
    expect(world.playerBullets.count).toBe(1);
  });
});

describe('the siege mortar', () => {
  /** Lobs one shell at a target behind a wall, and waits for it to land. */
  function lob(isOffline: boolean, offset = 0) {
    const world = fitted({ leftArm: 'siege-mortar' });
    const { x, y } = world.player;
    world.room.cover = [{ x: x + 90, y: y - 60, w: 20, h: 120 }];
    world.arena = buildArena(world.room);
    const target = addTarget(world, 200, 1000);
    if (isOffline) offline(world);
    step(world, { ...NO_INPUT, aimAt: { x: target.x + offset, y: target.y }, fire: true });
    expect(world.shells).toHaveLength(1);
    rest(world, 90);
    expect(world.tally.shellLandings).toBe(1);
    return target.harm;
  }

  it('lands on what is behind cover, and its fragments add to it', () => {
    const world = fitted({});
    const { lob: shell } = world.content.patterns.get('siege-mortar')!;
    const fragments = world.content.patterns.get('mortar-burst')!;
    expect(lob(false)).toBe(shell!.landDamage + fragments.bulletsPerVolley * fragments.damage);
    // Out of its circle, a fragment or two still reach.
    expect(lob(false, 80)).toBeGreaterThan(0);
    expect(lob(false, 80)).toBeLessThan(4);
  });

  it('offline, does not burst', () => {
    const world = fitted({});
    const { lob: shell } = world.content.patterns.get('siege-mortar')!;
    expect(lob(true)).toBe(shell!.landDamage);
    expect(lob(true, 80)).toBe(0);
  });
});

describe('the arc blade', () => {
  it('hurts each enemy in its arc once a sweep, and none behind or out of reach', () => {
    const world = fitted({ leftArm: 'arc-blade' });
    const { sweep } = armOf(world, 'arc-blade');
    const near = [addTarget(world, 60, 1000), addTarget(world, 40, 1000, -50)];
    const missed = [addTarget(world, -60, 1000), addTarget(world, 78 + 20, 1000)];
    step(world, right(world, true));
    rest(world, 30);
    expect(world.tally).toMatchObject({ sweeps: 1, enemyHits: 2 });
    expect(world.tally.armShots.leftArm).toBe(1);
    for (const enemy of near) expect(enemy.harm).toBe(sweep!.damage);
    for (const enemy of missed) expect(enemy.harm).toBe(0);
    expect(heat(world)).toBeGreaterThan(0);
  });

  it('sweeps again and again while the trigger is held, at its own rate', () => {
    const world = fitted({ leftArm: 'arc-blade' });
    const target = addTarget(world, 60, 1000);
    hold(world, 120);
    const { fireRate, sweep } = armOf(world, 'arc-blade');
    expect(world.tally.sweeps).toBe(Math.ceil(2 * fireRate));
    expect(target.harm).toBe(world.tally.sweeps * sweep!.damage);
  });

  it('destroys the enemy bullets in its arc for as long as it lasts, but not those behind', () => {
    const world = fitted({ leftArm: 'arc-blade' });
    world.invulnerable = true;
    for (const angle of [0, 40, -40]) shootAt(world, 60, angle, 0);
    shootAt(world, 60, 180, 0);
    // This one comes into reach only once the sweep has begun.
    shootAt(world, 100, 10, 240);
    step(world, right(world, true));
    expect(world.enemyBullets.count).toBe(2);
    rest(world, 6);
    expect(world.enemyBullets.count).toBe(1);
    expect(world.tally.cuts).toBe(4);
  });

  it('keeps the way it was swung, and shows its age and angle', () => {
    const world = fitted({ leftArm: 'arc-blade' });
    const target = addTarget(world, -60, 1000);
    step(world, right(world, true));
    expect(gun(world).sweep).toMatchObject({ age: 0, angle: 0 });
    // Turned right round in the next step, it still cuts to the right.
    step(world, { ...NO_INPUT, aimAt: { x: target.x, y: target.y } });
    expect(gun(world).sweep).toMatchObject({ age: 1, angle: 0 });
    expect(target.harm).toBe(0);
  });

  it('does not reach through cover', () => {
    const world = fitted({ leftArm: 'arc-blade' });
    const { x, y } = world.player;
    world.room.cover = [{ x: x + 25, y: y - 60, w: 16, h: 120 }];
    world.arena = buildArena(world.room);
    const target = addTarget(world, 62, 1000);
    hold(world, 30);
    expect(world.tally.sweeps).toBe(1);
    expect(target.harm).toBe(0);
  });

  it('offline, hurts by 1 and leaves bullets alone', () => {
    const world = fitted({ leftArm: 'arc-blade' });
    world.invulnerable = true;
    offline(world);
    const target = addTarget(world, 60, 1000);
    shootAt(world, 40, 40, 0);
    step(world, right(world, true));
    rest(world, 10);
    expect(target.harm).toBe(1);
    expect(world.enemyBullets.count).toBe(1);
  });
});

describe('the bulwark shield', () => {
  it('stops the bullets that come from the front while fire is held, each for some heat', () => {
    const world = fitted({ leftArm: 'bulwark-shield' });
    const { heatPerBullet } = armOf(world, 'bulwark-shield').shield!;
    for (const angle of [0, 30, -50]) shootAt(world, 60, angle);
    hold(world, 1);
    expect(gun(world).up).toBe(true);
    hold(world, 20);
    expect(world.tally).toMatchObject({ blocks: 3, playerHits: 0, shots: 0 });
    // Its own sound plays for each.
    expect(world.tally.armShots.leftArm).toBe(3);
    expect(heat(world)).toBeGreaterThan(2 * heatPerBullet);
    expect(gun(world).sinceShot).not.toBeNull();
  });

  it('stops none from behind, and none once it is let go', () => {
    for (const [angle, fire] of [
      [180, true],
      [0, false],
    ] as const) {
      const world = fitted({ leftArm: 'bulwark-shield' });
      shootAt(world, 60, angle);
      for (let i = 0; i < 20; i++) step(world, right(world, fire));
      expect(world.tally).toMatchObject({ blocks: 0, playerHits: 1 });
    }
  });

  it('drops when it overheats, with the bullets after that coming through', () => {
    const world = fitted({ leftArm: 'bulwark-shield' });
    armOf(world, 'bulwark-shield').shield!.heatPerBullet = 60;
    for (const distance of [60, 80, 100]) shootAt(world, distance);
    hold(world, 40);
    expect(world.tally).toMatchObject({ blocks: 2, playerHits: 1 });
    expect(isOverheated(world.player.weapon.heat)).toBe(true);
    expect(gun(world).up).toBe(false);
  });

  it('slows the walk while it is up, and two slow it no more than one', () => {
    /** How far the mech walks up in half a second. */
    const walked = (parts: Parameters<typeof fitted>[0], fire: boolean): number => {
      const world = fitted(parts);
      const { y } = world.player;
      // The first step only raises it.
      for (let i = 0; i < 31; i++) step(world, right(world, fire, { moveY: i === 0 ? 0 : -1 }));
      return y - world.player.y;
    };
    const one = { leftArm: 'bulwark-shield' };
    const share = armOf(fitted(one), 'bulwark-shield').shield!.speedShare;
    const free = walked(one, false);
    expect(walked(one, true)).toBeCloseTo(free * share);
    const two = { leftArm: 'bulwark-shield', rightArm: 'bulwark-shield', legs: 'siege-legs' };
    expect(walked(two, true)).toBeCloseTo(walked(two, false) * share);
  });

  it('offline, covers a narrower arc', () => {
    const world = fitted({ leftArm: 'bulwark-shield' });
    offline(world);
    const { half } = statsOf(world).guns.leftArm!.shield!;
    expect((half * 360) / Math.PI).toBeCloseTo(120 * world.tuning.offline.shieldArcShare);
    shootAt(world, 60, 0);
    shootAt(world, 60, 55);
    hold(world, 20);
    expect(world.tally).toMatchObject({ blocks: 1, playerHits: 1 });
  });
});

describe('the spotter drone', () => {
  it('shoots the nearest enemy in range by itself, whatever is held', () => {
    for (const fire of [false, true]) {
      const world = fitted({ leftArm: 'spotter-drone' });
      const near = addTarget(world, -150, 1000, 40);
      const far = addTarget(world, 220, 1000);
      for (let i = 0; i < 120; i++) step(world, right(world, fire));
      expect(near.harm).toBeGreaterThanOrEqual(5);
      expect(far.harm).toBe(0);
      expect(world.tally.shots).toBe(2 * armOf(world, 'spotter-drone').fireRate);
      // Left of the mech and a little below: the way its last shot went.
      expect(Math.cos(gun(world).shotAngle)).toBeLessThan(-0.9);
      expect(gun(world).sinceShot).toBeLessThan(20);
    }
  });

  it('waits for one in range with a clear line', () => {
    const world = fitted({ leftArm: 'spotter-drone' });
    const { range } = armOf(world, 'spotter-drone').auto!;
    const target = addTarget(world, range + 60, 1000);
    rest(world, 60);
    expect(world.tally.shots).toBe(0);
    const { x, y } = world.player;
    target.x = x + 200;
    world.room.cover = [{ x: x + 100, y: y - 60, w: 20, h: 120 }];
    world.arena = buildArena(world.room);
    rest(world, 60);
    expect(world.tally.shots).toBe(0);
    target.y = y - 200;
    rest(world, 60);
    expect(world.tally.shots).toBeGreaterThan(0);
  });

  it('adds heat, but does not hold up the cooling', () => {
    const world = fitted({ leftArm: 'spotter-drone' });
    addTarget(world, 150, 1000);
    const { heatLoad } = armOf(world, 'spotter-drone');
    world.player.weapon.heat.value = 60;
    rest(world, 180);
    expect(world.tally.shots).toBeGreaterThan(5);
    expect(heat(world)).toBeLessThan(heatLoad + 5);
  });

  it('holds its fire while the mech is down', () => {
    const world = fitted({ leftArm: 'spotter-drone' });
    addTarget(world, 150, 1000);
    world.player.armour.downFor = 0;
    rest(world, 30);
    expect(world.tally.shots).toBe(0);
  });

  it('offline, still shoots, but at the weak rate', () => {
    const world = fitted({ leftArm: 'spotter-drone' });
    addTarget(world, 150, 1000);
    offline(world);
    rest(world, 120);
    expect(world.tally.shots).toBe(2 * world.tuning.offline.armFireRate);
  });
});
