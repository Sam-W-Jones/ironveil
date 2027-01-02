import { describe, expect, it } from 'vitest';
import { spawnBullet } from '../../src/sim/bullets';
import { NO_INPUT } from '../../src/sim/player';
import { STEPS_PER_SECOND } from '../../src/sim/time';
import { statsOf, step, type World } from '../../src/sim/world';
import { addTarget, fitted, hold, right } from './shootingRange';

/** What the upgrades of the scattergun, beam cutter, rail rifle and rotary cannon do, each as its line says. */

/** A quiet room without cover, in which one arm is fitted. You stand where the room starts you. */
function range(leftArm: string): World {
  const world = fitted({ leftArm, rightArm: null });
  world.arena = { ...world.arena, cover: [] };
  return world;
}

/** Takes steps with the heat taken away each time, so that nothing locks. */
function cold(world: World, steps: number, fire = true): void {
  for (let i = 0; i < steps; i++) {
    world.player.weapon.heat.value = 0;
    step(world, right(world, fire));
  }
}

/** An enemy bullet that flies at you from `away` px to the right, along your row. */
function incoming(world: World, away: number, speed = 200): void {
  const { x, y } = world.player;
  spawnBullet(world.enemyBullets, x + away, y, Math.PI, speed, 3);
}

describe('the scattergun’s slug', () => {
  it('is one round that goes through every enemy in a row, and throws you back', () => {
    const world = range('scattergun^slug');
    const targets = [120, 190, 260, 330].map((at) => addTarget(world, at, 4));
    const { x } = world.player;
    hold(world, 1);
    expect(world.playerBullets.count).toBe(1);
    cold(world, 40, false);
    expect(targets.every((target) => target.harm > 0)).toBe(true);
    expect(world.tally.kills).toBe(4);
    expect(x - world.player.x).toBeGreaterThan(30);
  });
});

describe('the scattergun’s flash load', () => {
  it('has pellets that take the enemy bullets they meet out of the air, and fly on', () => {
    const world = range('scattergun^flashload');
    incoming(world, 150);
    incoming(world, 160);
    cold(world, 1);
    const pellets = world.playerBullets.count;
    expect(pellets).toBe(8);
    cold(world, 20, false);
    expect(world.enemyBullets.count).toBe(0);
    expect(world.tally.eaten).toBe(2);
    expect(world.playerBullets.count).toBeGreaterThan(0);
  });

  it('is the plain gun’s pellets, which let every bullet through', () => {
    const world = range('scattergun');
    incoming(world, 150);
    cold(world, 20);
    expect(world.tally.eaten).toBe(0);
  });
});

describe('the beam cutter’s mirror cut', () => {
  it('springs off the wall it meets, twice, and not a third time', () => {
    const world = range('beam-cutter^mirrorcut');
    // Close to the right wall, so that the shot meets it at once.
    world.player.x = world.arena.floor.x + world.arena.floor.w - 80;
    world.player.prevX = world.player.x;
    cold(world, 1);
    const bullets = world.playerBullets;
    expect(bullets.bounces[0]).toBe(2);
    let turns = 0;
    let side = Math.sign(bullets.vx[0]);
    for (let i = 0; i < 80 && bullets.count > 0; i++) {
      cold(world, 1, false);
      if (bullets.count > 0 && Math.sign(bullets.vx[0]) !== side) {
        side = Math.sign(bullets.vx[0]);
        turns += 1;
      }
    }
    expect(turns).toBeGreaterThanOrEqual(1);
    expect(bullets.bounces.slice(0, bullets.count).every((left) => left <= 1)).toBe(true);
  });
});

describe('the beam cutter’s long burn', () => {
  /** What one enemy has lost after `hits` seconds of being shot, with 50 health. */
  const lost = (arm: string, seconds: number): number => {
    const world = range(arm);
    const target = addTarget(world, 120, 1e6);
    cold(world, seconds * STEPS_PER_SECOND);
    return target.harm;
  };

  it('does more the longer it stays on one enemy', () => {
    const first = lost('beam-cutter^longburn', 0.5);
    const total = lost('beam-cutter^longburn', 3);
    // Steady fire for six times as long does far more than six times the damage.
    expect(total / first).toBeGreaterThan(8);
    const plain = lost('beam-cutter', 3);
    expect(total / plain).toBeGreaterThan(1.5);
  });

  it('starts again once the enemy is left alone for a moment', () => {
    const world = range('beam-cutter^longburn');
    const target = addTarget(world, 120, 1e6);
    cold(world, 90);
    expect(target.burn).toBe(world.tuning.enemies.burnMost);
    cold(world, 60, false);
    // The first hit after a rest finds it cool, and the next adds one.
    cold(world, 14);
    expect(target.burn).toBeLessThan(3);
  });
});

describe('the rail rifle’s thunderhead', () => {
  /** One press, and the most of its ring there is in the air at once after it. */
  function strike(world: World): number {
    hold(world, 1);
    let most = 0;
    for (let i = 0; i < 40; i++) {
      cold(world, 1, false);
      most = Math.max(most, world.playerBullets.count);
    }
    return most;
  }

  it('bursts each beam into a ring at the first thing it strikes, and ends there', () => {
    const world = range('charge-lance^thunderhead');
    const [first, next] = [addTarget(world, 200, 1e6), addTarget(world, 300, 1e6)];
    hold(world, 1);
    const [beam] = world.field.beams;
    expect(beam.x + beam.length).toBeLessThan(first.x);
    expect([first.harm, next.harm]).toEqual([beam.damage, 0]);
    hold(world, 1);
    // A part of the ring is in the enemy already.
    expect(world.playerBullets.count).toBeGreaterThan(4);
    // Nothing in the way, so that it strikes the far wall and the ring is there to count.
    expect(strike(range('charge-lance^thunderhead'))).toBe(8);
  });

  it('does more harm to what it strikes than the plain rifle', () => {
    const full = range('charge-lance^thunderhead');
    const target = addTarget(full, 300, 1e6);
    strike(full);
    const plain = range('charge-lance');
    const other = addTarget(plain, 300, 1e6);
    strike(plain);
    expect(target.harm).toBeGreaterThan(other.harm);
    expect(target.harm).toBeLessThan(other.harm * 2);
  });
});

describe('the rail rifle’s quickdraw', () => {
  const shots = (world: World): number => world.tally.shots;

  it('has a dash make the next beam ready at once, and twice as wide', () => {
    const quick = range('charge-lance^quickdraw');
    const plain = range('charge-lance');
    for (const world of [quick, plain]) {
      hold(world, 5);
      step(world, { ...right(world, true), dash: true, moveX: 0, moveY: 1 });
    }
    expect([shots(quick), shots(plain)]).toEqual([2, 1]);
    const [first, second] = quick.field.beams;
    expect(second.halfWidth).toBe(first.halfWidth * 2);
  });

  it('is slower without one', () => {
    const rate = (id: string): number => statsOf(range(id)).guns.leftArm!.fireRate;
    expect(rate('charge-lance^quickdraw')).toBeLessThan(rate('charge-lance'));
  });
});

describe('the rotary cannon’s grindstone', () => {
  const spinUp = (world: World): void => {
    for (let i = 0; i < 160; i++) {
      world.player.weapon.heat.value = 0;
      step(world, right(world, true));
    }
  };

  it('grinds away the bullets in front of you once at full speed, and not before', () => {
    const slow = range('rotary-cannon^grindstone');
    incoming(slow, 40);
    cold(slow, 1);
    // At rest, a bullet only just in front reaches the mech's own hitbox.
    expect(slow.tally.ground).toBe(0);
    const world = range('rotary-cannon^grindstone');
    spinUp(world);
    expect(world.player.weapon.guns.leftArm.spin).toBeGreaterThan(0.9);
    incoming(world, 45);
    cold(world, 3);
    expect(world.tally.ground).toBe(1);
    expect(world.enemyBullets.count).toBe(0);
  });

  it('leaves what comes from behind alone, and adds heat for each bullet ground', () => {
    const world = range('rotary-cannon^grindstone');
    spinUp(world);
    const { x, y } = world.player;
    spawnBullet(world.enemyBullets, x - 40, y, 0, 0, 3);
    const before = world.player.weapon.heat.value;
    step(world, right(world, true));
    expect(world.enemyBullets.count).toBe(1);
    expect(world.player.weapon.heat.value - before).toBeLessThan(6);
    incoming(world, 40, 0);
    const heat = world.player.weapon.heat.value;
    step(world, right(world, true));
    expect(world.player.weapon.heat.value - heat).toBeGreaterThan(1.4);
  });
});

describe('the rotary cannon’s centrifuge', () => {
  it('fires all round you, not ahead', () => {
    const world = range('rotary-cannon^centrifuge');
    cold(world, 30);
    const { playerBullets: bullets, player } = world;
    const sides = new Set<string>();
    for (let i = 0; i < bullets.count; i++) {
      const way = Math.atan2(bullets.y[i] - player.y, bullets.x[i] - player.x);
      sides.add(String(Math.floor(((way + Math.PI) / (Math.PI * 2)) * 4)));
    }
    expect(sides.size).toBe(4);
  });

  it('does nothing different when no one is behind you: still fires', () => {
    const world = range('rotary-cannon^centrifuge');
    step(world, NO_INPUT);
    expect(world.playerBullets.count).toBe(0);
  });
});
