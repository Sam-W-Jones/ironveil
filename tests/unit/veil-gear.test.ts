import { describe, expect, it } from 'vitest';
import { loadBuiltInContent } from '../../src/data/content';
import { abilitiesOf } from '../../src/sim/abilities';
import { spawnBullet } from '../../src/sim/bullets';
import { MAX_ENEMIES } from '../../src/sim/limits';
import { NO_INPUT } from '../../src/sim/player';
import { clearAllBullets } from '../../src/sim/room';
import { enemyPace } from '../../src/sim/stillness';
import { statsOf, step, type World } from '../../src/sim/world';
import { play, put, roomWith } from './foes';
import { addTarget, fitted, hold, rest, right } from './shootingRange';

/** The Veil-touched arms, head and back of Phase 5: working, and offline. */

const content = loadBuiltInContent();

describe('the echo carbine', () => {
  const echo = { leftArm: 'echo-carbine' };

  it('fires each volley again half a second later, from the same place and the same way', () => {
    const world = roomWith(echo);
    const { playerBullets: bullets } = world;
    step(world, right(world, true));
    expect(bullets.count).toBe(1);
    const first = [bullets.x[0], bullets.y[0], bullets.vx[0], bullets.vy[0]];
    expect(world.echoes).toMatchObject([{ slot: 'leftArm', age: 0, steps: 30, volley: 0 }]);
    // Off somewhere else, looking the other way.
    const away = { ...NO_INPUT, moveY: 1, aimAt: { x: 0, y: 0 } };
    play(world, 29, () => expect(world.tally.echoes).toBe(0), away);
    bullets.count = 0;
    step(world, away);
    expect(bullets.count).toBe(1);
    expect([bullets.x[0], bullets.y[0], bullets.vx[0], bullets.vy[0]]).toEqual(first);
    expect(world.echoes).toEqual([]);
    expect(world.tally).toMatchObject({ shots: 1, echoes: 1 });
    // And no echo of the echo.
    play(world, 60, () => {}, away);
    expect(world.tally.echoes).toBe(1);
  });

  it('adds no heat for an echo', () => {
    const world = roomWith(echo);
    step(world, right(world, true));
    const { value } = world.player.weapon.heat;
    play(world, 23);
    expect(world.player.weapon.heat.value).toBe(value);
    play(world, 60);
    expect(world.tally.echoes).toBe(1);
    expect(world.player.weapon.heat.value).toBe(3);
  });

  it('hits with both, and fires as many echoes as shots', () => {
    const world = fitted(echo);
    const target = addTarget(world, 200, 1000);
    hold(world, 60);
    rest(world, 60);
    expect(world.tally.echoes).toBe(world.tally.shots);
    expect(target.harm).toBe(2 * world.tally.shots);
  });

  it('still comes after the arm is lost, and is gone with the bullets when a room is cleared', () => {
    const world = roomWith(echo);
    step(world, right(world, true));
    world.player.build.leftArm = null;
    play(world, 30);
    expect(world.tally.echoes).toBe(1);

    const left = roomWith(echo);
    step(left, right(left, true));
    expect(left.echoes).toHaveLength(1);
    clearAllBullets(left);
    expect(left.echoes).toEqual([]);
  });

  it('fires weak single shots with no echo while it is offline', () => {
    const world = roomWith(echo);
    world.player.armour.offline.leftArm = true;
    play(world, 120, () => {}, right(world, true));
    expect(world.tally.shots).toBeGreaterThan(2);
    expect(world.echoes).toEqual([]);
    expect(world.tally.echoes).toBe(0);
  });
});

describe('the hollow lance', () => {
  const lance = { leftArm: 'hollow-lance' };

  it('passes through cover, and out through the walls', () => {
    const world = roomWith(lance, [{ x: 300, y: 400, w: 300, h: 100 }]);
    step(world, right(world, true));
    const { playerBullets: bullets } = world;
    let farthest = 0;
    for (let n = 0; n < 200 && bullets.count > 0; n++) {
      farthest = Math.max(farthest, bullets.x[0]);
      step(world, NO_INPUT);
    }
    // The room is 1200 wide, its walls included.
    expect(farthest).toBeGreaterThan(1185);
    expect(farthest).toBeLessThan(1220);
    expect(bullets.count).toBe(0);
  });

  it('hurts everything in its way, behind cover too, however many there are', () => {
    const world = roomWith(lance, [{ x: 300, y: 380, w: 40, h: 140 }]);
    const targets = Array.from({ length: MAX_ENEMIES }, (_, n) =>
      addTarget(world, 180 + n * 24, 1000),
    );
    // Far off, or the shot from the arm's side would slant across the row.
    step(world, { ...NO_INPUT, fire: true, aimAt: { x: 1e6, y: world.player.y } });
    rest(world, 100);
    const damage = content.patterns.get('hollow-lance')!.damage;
    expect(targets.map(({ harm }) => harm)).toEqual(targets.map(() => damage));
  });

  it('goes through a plate', () => {
    const world = roomWith(lance);
    const foe = put(world, 'bulwark', { x: 500, y: 450 }, { idle: 0 });
    step(world, right(world, true));
    play(world, 40);
    expect(foe.harm).toBe(content.patterns.get('hollow-lance')!.damage);
    expect(world.tally.plateHits).toBe(0);
  });

  it('is a weak single shot offline, as every gun is', () => {
    const world = roomWith(lance);
    world.player.armour.offline.leftArm = true;
    const gun = statsOf(world).guns.leftArm!;
    expect(gun.single).toBe(true);
    expect(gun.fireRate).toBeLessThanOrEqual(world.tuning.offline.armFireRate);
    expect(gun.heatPerShot).toBeLessThanOrEqual(world.tuning.offline.armHeat);
  });
});

describe('second sight', () => {
  it('tells the drawing how far ahead to look, and nothing offline', () => {
    const world = fitted({ head: 'second-sight' });
    expect(statsOf(world).sight).toEqual({ pathMs: 500 });
    world.player.armour.offline.head = true;
    expect(statsOf(world).sight).toBeNull();
    expect(statsOf(fitted({})).sight).toBeNull();
  });
});

describe('stillness', () => {
  const still = { back: 'stillness' };
  const q = (world: World) => right(world, false, { ability: true });

  it('slows every enemy bullet to a quarter for a second and a half, then lets them go', () => {
    const world = roomWith(still);
    const { enemyBullets: bullets } = world;
    spawnBullet(bullets, 100, 100, 0, 60, 4);
    spawnBullet(bullets, 1100, 800, Math.PI, 60, 4);
    const moved = (): number => bullets.x[0] - bullets.prevX[0];
    step(world, q(world));
    expect(moved()).toBeCloseTo(1);
    const paces: number[] = [];
    play(world, 130, () => paces.push(moved()));
    expect(paces.filter((pace) => pace === 0.25)).toHaveLength(91);
    expect(paces.slice(0, 90).every((pace) => pace === 0.25)).toBe(true);
    // 400 ms, or 24 steps, to pick up speed, a little more in each.
    const rise = paces.slice(90, 115);
    expect(rise).toEqual([...rise].sort((a, b) => a - b));
    expect(paces[102]).toBeCloseTo(0.625);
    expect(paces.slice(114).every((pace) => Math.abs(pace - 1) < 1e-9)).toBe(true);
    expect(bullets.x[1]).toBeCloseTo(1200 - bullets.x[0]);
    expect(world.tally.stills).toBe(1);
  });

  it('does not slow your own bullets or shells', () => {
    const world = roomWith({ ...still, leftArm: 'autocannon', rightArm: 'siege-mortar' });
    step(world, q(world));
    step(world, right(world, true));
    step(world, NO_INPUT);
    const { playerBullets: bullets, shells } = world;
    expect(Math.hypot(bullets.vx[0], bullets.vy[0])).toBeCloseTo(700 / 60);
    const flown = Math.hypot(bullets.x[0] - bullets.prevX[0], bullets.y[0] - bullets.prevY[0]);
    expect(flown).toBeCloseTo(700 / 60);
    expect(shells[0]).toMatchObject({ side: 'player', age: 1 });
  });

  it('slows bullets fired meanwhile, and shells, which land a little late', () => {
    const landing = (slowed: boolean): number => {
      const world = roomWith(still);
      const from = { x0: 900, y0: 450, x1: 600, y1: 450, age: 0, prevAge: 0, steps: 60 };
      const shell = { side: 'enemy', ...from, radius: 30, damage: 1, pierces: false } as const;
      world.shells.push({ ...shell, burst: null, maker: null });
      if (slowed) step(world, q(world));
      let n = slowed ? 1 : 0;
      for (; n < 400 && world.tally.shellLandings === 0; n++) step(world, NO_INPUT);
      return n;
    };
    expect(landing(false)).toBe(60);
    // One step at full speed, 90 at a quarter, 24 speeding up, and the rest.
    expect(landing(true)).toBeGreaterThan(130);
    expect(landing(true)).toBeLessThan(145);

    const world = roomWith(still);
    step(world, q(world));
    spawnBullet(world.enemyBullets, 100, 100, 0, 60, 4);
    step(world, NO_INPUT);
    expect(world.enemyBullets.x[0]).toBeCloseTo(100.25);
  });

  it('changes when a bullet gets somewhere, not where it goes', () => {
    /** The way a homing bullet with a range takes, ends included. */
    const way = (slowed: boolean) => {
      const world = roomWith(still);
      const traits = { damage: 1, range: 250, pierce: 0, homing: 0.02 };
      spawnBullet(world.enemyBullets, 500, 200, 0, 240, 4, traits);
      if (slowed) step(world, q(world));
      let end = { x: 0, y: 0 };
      for (let n = 0; n < 600 && world.enemyBullets.count > 0; n++) {
        end = { x: world.enemyBullets.x[0], y: world.enemyBullets.y[0] };
        step(world, NO_INPUT);
      }
      return end;
    };
    const [plain, slowed] = [way(false), way(true)];
    expect(Math.hypot(plain.x - slowed.x, plain.y - slowed.y)).toBeLessThan(4);
  });

  it('recharges as the pulse does, and says so to the HUD', () => {
    const world = roomWith(still);
    const { cooldownMs } = statsOf(world).backs.back.stillness!;
    const ability = () => abilitiesOf(world.player, statsOf(world))[0];
    expect(ability()).toEqual({ slot: 'back', kind: 'stillness', charge: 1, active: false });
    step(world, q(world));
    expect(ability()).toMatchObject({ kind: 'stillness', active: true });
    expect(ability()!.charge).toBeLessThan(0.01);
    play(world, 89, () => expect(ability()!.active).toBe(true));
    play(world, 1);
    expect(ability()!.active).toBe(false);
    const all = (cooldownMs / 1000) * 60;
    // Too soon, by one step.
    play(world, all - 90 - 2);
    step(world, q(world));
    expect(world.tally.stills).toBe(1);
    step(world, q(world));
    expect(world.tally.stills).toBe(2);
  });

  it('does nothing offline, and stops at once if it is lost while at work', () => {
    const world = roomWith(still);
    step(world, q(world));
    expect(enemyPace(world.player.backs.back.still, statsOf(world).backs.back.stillness)).toBe(
      0.25,
    );
    world.player.armour.offline.back = true;
    expect(statsOf(world).backs.back.stillness).toBeNull();
    expect(enemyPace(world.player.backs.back.still, statsOf(world).backs.back.stillness)).toBe(1);
    expect(abilitiesOf(world.player, statsOf(world))).toEqual([]);
    play(world, 1000);
    step(world, q(world));
    expect(world.tally.stills).toBe(1);
  });
});

describe('the Veil-touched parts', () => {
  it('are one for every slot, and two arms, with the exposure the plan gives them, but for the strange', () => {
    const veil = [...content.parts.values()].filter(
      ({ tier, strange }) => tier === 'veil' && !strange,
    );
    expect(veil.map(({ id, slot, exposure }) => `${id}: ${slot}, ${exposure}`)).toEqual([
      ...['null-core: core, 3', 'slip-legs: legs, 2'],
      ...['echo-carbine: arm, 1', 'hollow-lance: arm, 2'],
      ...['second-sight: head, 1', 'stillness: back, 2'],
    ]);
  });
});
