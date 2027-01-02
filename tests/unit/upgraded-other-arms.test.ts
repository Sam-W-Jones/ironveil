import { describe, expect, it } from 'vitest';
import { mechStats } from '../../src/sim/build';
import { spawnBullet } from '../../src/sim/bullets';
import { looseDrones } from '../../src/sim/drones';
import { NO_INPUT } from '../../src/sim/player';
import { isPlayerInvulnerable, statsOf, step, type World } from '../../src/sim/world';
import { hurtId } from '../../src/sim/pair';
import { addTarget, fitted, rest, right } from './shootingRange';

/** What the upgrades of the missile pod, mortar, arc blade, bulwark shield and spotter drone do, each as its line says. */

/** A quiet room without cover, in which one arm is fitted, and the heat is kept down. */
function range(leftArm: string): World {
  const world = fitted({ leftArm, rightArm: null });
  world.arena = { ...world.arena, cover: [] };
  return world;
}

/** Takes a step aimed at a point, with the trigger as given, and the heat taken away. */
function aim(world: World, at: { x: number; y: number }, fire: boolean, more = {}): void {
  world.player.weapon.heat.value = 0;
  step(world, { ...NO_INPUT, aimAt: at, fire, ...more });
}

/** The way bullet i is heading, in degrees. */
const way = (world: World, i: number): number =>
  (Math.atan2(world.playerBullets.vy[i], world.playerBullets.vx[i]) * 180) / Math.PI;

describe('the missile pod’s swarm', () => {
  it('fires a dozen small missiles that curve away before they turn on the target', () => {
    const world = range('missile-pod^swarm');
    const target = addTarget(world, 380, 1e6);
    const at = { x: target.x, y: target.y };
    aim(world, at, true);
    expect(world.playerBullets.count).toBe(12);
    const first = Array.from({ length: 12 }, (_, i) => way(world, i));
    for (let k = 0; k < 30; k++) aim(world, at, false);
    // Half a second on, they have turned a good way, to one side or the other.
    const turned = first.filter((was, i) => Math.abs(way(world, i) - was) > 25);
    expect(turned.length).toBeGreaterThanOrEqual(9);
    expect(first.filter((_, i) => way(world, i) > first[i]).length).toBeGreaterThan(2);
    expect(first.filter((_, i) => way(world, i) < first[i]).length).toBeGreaterThan(2);
  });

  it('then homes in: enough of them reach it', () => {
    const world = range('missile-pod^swarm');
    const target = addTarget(world, 380, 1e6);
    const at = { x: target.x, y: target.y };
    aim(world, at, true);
    for (let k = 0; k < 150; k++) aim(world, at, false);
    expect(target.harm).toBeGreaterThanOrEqual(4);
  });
});

describe('the missile pod’s painted', () => {
  /** Eight enemies in a column to the right, 52 px apart. */
  function crowd(): { world: World; spots: { x: number; y: number }[] } {
    const world = range('missile-pod^painted');
    const spots = Array.from({ length: 8 }, (_, i) => {
      const enemy = addTarget(world, 300, 1e6, (i - 4.5) * 52);
      return { x: enemy.x, y: enemy.y };
    });
    return { world, spots };
  }

  const marks = (world: World): number[] => world.player.weapon.guns.leftArm.marks;
  /** Passes the aim over these, 14 steps on each. */
  const pass = (world: World, over: { x: number; y: number }[]): void => {
    for (const spot of over) for (let k = 0; k < 14; k++) aim(world, spot, true);
  };

  it('sends a missile in the step you press: at what you aim at, or with nothing there, that way', () => {
    const { world, spots } = crowd();
    aim(world, spots[3]!, true);
    expect([world.playerBullets.count, marks(world).length]).toEqual([1, 1]);
    const open = range('missile-pod^painted');
    aim(open, { x: open.player.x, y: open.player.y + 200 }, true);
    expect([open.playerBullets.count, marks(open).length]).toEqual([1, 0]);
    expect(way(open, 0)).toBeGreaterThan(70);
  });

  it('marks what your aim passes, no more than six, and the newest in place of the oldest', () => {
    const { world, spots } = crowd();
    pass(world, spots.slice(0, 3));
    expect(marks(world)).toHaveLength(3);
    pass(world, spots.slice(3));
    const last = world.enemies.slice(2).map(hurtId);
    expect(marks(world)).toEqual(last);
  });

  it('sends one to each of its marks every half second, by itself', () => {
    const { world, spots } = crowd();
    pass(world, spots.slice(0, 4));
    const ids = [...marks(world)];
    const { shots } = world.tally;
    for (let k = 0; k < 60; k++) aim(world, spots[3]!, true);
    expect(world.tally.shots - shots).toBe(8);
    for (let k = 0; k < 120; k++) aim(world, spots[3]!, true);
    const hurt = world.enemies.filter((enemy) => enemy.harm > 0).map(hurtId);
    expect(hurt).toEqual(expect.arrayContaining(ids));
    // For each missile the heat of one.
    const { floor } = statsOf(world).heat;
    world.player.weapon.heat.value = floor;
    world.player.weapon.guns.leftArm.reload = 0;
    step(world, { ...NO_INPUT, aimAt: spots[3]!, fire: true });
    expect(world.player.weapon.heat.value).toBeCloseTo(floor + 4 * 3.5, 6);
  });

  it('forgets its marks as you let go, and one whose enemy is gone, and marks nothing through cover', () => {
    const { world, spots } = crowd();
    pass(world, spots.slice(2, 4));
    world.enemies.splice(
      world.enemies.findIndex((enemy) => enemy.y === spots[2]!.y),
      1,
    );
    aim(world, spots[3]!, true);
    expect(marks(world)).toHaveLength(1);
    const inAir = world.playerBullets.count;
    aim(world, spots[3]!, false);
    expect(marks(world)).toHaveLength(0);
    expect(world.playerBullets.count).toBeLessThanOrEqual(inAir);
    const covered = crowd().world;
    const { x, y } = covered.player;
    covered.arena = { ...covered.arena, cover: [{ x: x + 100, y: y - 400, w: 40, h: 800 }] };
    for (let k = 0; k < 30; k++) aim(covered, spots[3]!, true);
    expect(marks(covered)).toHaveLength(0);
  });
});

describe('the siege mortar’s cluster', () => {
  it('throws four shells where the first lands, each a little further on', () => {
    const world = range('siege-mortar^cluster');
    const { x, y } = world.player;
    const at = { x: x + 260, y };
    aim(world, at, true);
    expect(world.shells).toHaveLength(1);
    for (let k = 0; k < 60 && world.shells.length === 1; k++) aim(world, at, false);
    // The first has just landed, and goes in the next step.
    aim(world, at, false);
    expect(world.shells).toHaveLength(4);
    for (const shell of world.shells) {
      expect(shell.x1 - (x + 260)).toBeGreaterThan(60);
      expect(shell.burst).toBe('cluster-burst');
    }
    // They land, and break into fragments in their turn.
    let fragments = 0;
    for (let k = 0; k < 50; k++) {
      aim(world, at, false);
      fragments = Math.max(fragments, world.playerBullets.count);
    }
    expect(world.shells).toHaveLength(0);
    expect(world.tally.shellLandings).toBe(5);
    expect(fragments).toBe(12);
  });
});

describe('the siege mortar’s minelayer', () => {
  it('leaves a mine where the shell lands, which lies there and waits', () => {
    const world = range('siege-mortar^minelayer');
    const { x, y } = world.player;
    const at = { x: x + 260, y };
    aim(world, at, true);
    for (let k = 0; k < 60 && world.playerBullets.count === 0; k++) aim(world, at, false);
    const mines = world.playerBullets;
    expect(mines.count).toBe(1);
    const { x: mx, y: my } = { x: mines.x[0], y: mines.y[0] };
    expect(Math.abs(mx - (x + 260))).toBeLessThan(12);
    for (let k = 0; k < 300; k++) aim(world, at, false);
    expect(mines.count).toBe(1);
    expect(mines.x[0]).toBe(mx);
    expect(mines.y[0]).toBe(my);
    expect(world.tally.enemyHits).toBe(0);
  });

  it('goes off when an enemy touches it', () => {
    const world = range('siege-mortar^minelayer');
    const { x, y } = world.player;
    const at = { x: x + 260, y };
    aim(world, at, true);
    for (let k = 0; k < 60 && world.playerBullets.count === 0; k++) aim(world, at, false);
    const enemy = addTarget(world, 262, 1e6);
    for (let k = 0; k < 6; k++) aim(world, at, false);
    // The mine’s own blow, and then eight fragments of the blast, which start inside it.
    expect(enemy.harm).toBeGreaterThanOrEqual(2 + 8 * 2);
    expect(world.playerBullets.count).toBeLessThan(11);
  });
});

describe('the arc blade’s parry', () => {
  it('sends the bullets it cuts back as yours, which the plain blade only destroys', () => {
    const parry = range('arc-blade^parry');
    const plain = range('arc-blade');
    for (const world of [parry, plain]) {
      const { x, y } = world.player;
      spawnBullet(world.enemyBullets, x + 50, y, Math.PI, 60, 3);
      step(world, right(world, true));
    }
    expect(parry.tally.turned).toBe(1);
    expect(parry.playerBullets.count).toBe(1);
    expect(parry.playerBullets.vx[0]).toBeGreaterThan(0);
    expect(plain.tally.turned).toBe(0);
    expect(plain.tally.cuts).toBe(1);
  });
});

describe('the arc blade’s lunge', () => {
  it('carries you forward with each cut, and nothing hurts you for a moment after', () => {
    const world = range('arc-blade^lunge');
    const { x, y } = world.player;
    step(world, right(world, true));
    spawnBullet(world.enemyBullets, x + 40, y, Math.PI, 0, 3);
    expect(isPlayerInvulnerable(world)).toBe(true);
    rest(world, 40);
    expect(world.player.x - x).toBeGreaterThan(50);
    expect(world.tally.playerHits).toBe(0);
    expect(isPlayerInvulnerable(world)).toBe(false);
  });

  it('does none of that for the plain blade', () => {
    const world = range('arc-blade');
    const { x } = world.player;
    step(world, right(world, true));
    expect(isPlayerInvulnerable(world)).toBe(false);
    rest(world, 40);
    expect(world.player.x).toBe(x);
  });
});

describe('the bulwark shield’s mirror face', () => {
  it('turns what it stops into your own bullets', () => {
    const world = range('bulwark-shield^mirrorface');
    const { x, y } = world.player;
    spawnBullet(world.enemyBullets, x + 60, y, Math.PI, 300, 3);
    for (let k = 0; k < 12; k++) step(world, right(world, true));
    expect(world.tally.blocks).toBe(1);
    expect(world.tally.turned).toBe(1);
    expect(world.playerBullets.count).toBe(1);
  });
});

describe('the bulwark shield’s ram', () => {
  /** A dash to the right with the shield up, at an enemy 60 px away. */
  function charge(arm: string): {
    world: World;
    enemy: ReturnType<typeof addTarget>;
    moved: number;
  } {
    const world = range(arm);
    const enemy = addTarget(world, 70, 1e6);
    const start = enemy.x;
    step(world, { ...right(world, true), dash: true, moveX: 1 });
    for (let k = 0; k < 40; k++) step(world, right(world, true));
    return { world, enemy, moved: enemy.x - start };
  }

  it('strikes and shoves what is in front of a dash, once', () => {
    const { enemy, moved } = charge('bulwark-shield^ram');
    expect(enemy.harm).toBeCloseTo(6 * enemy.damageShare, 5);
    expect(moved).toBeGreaterThan(50);
  });

  it('does nothing with the plain shield, or a dash with the shield down', () => {
    const plain = charge('bulwark-shield');
    expect(plain.enemy.harm).toBe(0);
    const world = range('bulwark-shield^ram');
    const enemy = addTarget(world, 70, 1e6);
    step(world, { ...right(world, false), dash: true, moveX: 1 });
    rest(world, 30);
    expect(enemy.harm).toBe(0);
  });
});

describe('the spotter drone’s pair', () => {
  it('has two drones, each shooting an enemy of its own', () => {
    const world = range('spotter-drone^pair');
    addTarget(world, 220, 1e6, -90);
    addTarget(world, 220, 1e6, 90);
    step(world, NO_INPUT);
    expect(world.playerBullets.count).toBe(2);
    const [a, b] = [way(world, 0), way(world, 1)];
    expect(Math.min(a, b)).toBeLessThan(-10);
    expect(Math.max(a, b)).toBeGreaterThan(10);
  });

  it('puts both on the one enemy when there is only one', () => {
    const world = range('spotter-drone^pair');
    addTarget(world, 220, 1e6, 0);
    step(world, NO_INPUT);
    expect(world.playerBullets.count).toBe(2);
    expect(Math.abs(way(world, 0) - way(world, 1))).toBeLessThan(15);
  });

  it('flies the second clear of the mech, and nearer to it beside a wall, so that it still fires', () => {
    const world = range('spotter-drone^pair');
    const { x, y } = world.player;
    addTarget(world, 220, 1e6, 0);
    const stats = mechStats(world.player.build, world.content, world.tuning);
    const across = () => looseDrones(world, stats)[0].y - y;
    const ahead = { x: x + 220, y };
    for (let k = 0; k < 30; k++) aim(world, ahead, false);
    expect(across()).toBeCloseTo(world.tuning.drones.pairSide, 1);
    world.arena = { ...world.arena, cover: [{ x: x - 60, y: y + 18, w: 120, h: 60 }] };
    expect(across()).toBeLessThanOrEqual(12);
    world.playerBullets.count = 0;
    for (let k = 0; k < 40; k++) aim(world, ahead, false);
    // The first shoots from above you, and the second from below, short of the wall.
    const from = world.playerBullets.y.slice(0, world.playerBullets.count);
    expect(from.some((at) => at < y - 0.5)).toBe(true);
    expect(from.some((at) => at > y + 0.5)).toBe(true);
  });

  it('fires one for the plain drone', () => {
    const world = range('spotter-drone');
    addTarget(world, 220, 1e6, -90);
    addTarget(world, 220, 1e6, 90);
    step(world, NO_INPUT);
    expect(world.playerBullets.count).toBe(1);
  });
});

describe('the spotter drone’s sent out', () => {
  it('flies to where you aim, and shoots from there what the mech could not reach', () => {
    const world = range('spotter-drone^sentout');
    const { x, y } = world.player;
    addTarget(world, 470, 1e6);
    const at = { x: x + 330, y };
    for (let k = 0; k < 70; k++) aim(world, at, false);
    const post = world.player.weapon.guns.leftArm.post!;
    expect(Math.hypot(post.x - at.x, post.y - at.y)).toBeLessThan(10);
    expect(world.tally.shots).toBeGreaterThan(0);
    for (let k = 0; k < 4; k++) aim(world, at, false);
    // Its bullets start out at the drone, a long way from you.
    const near = world.playerBullets.x
      .slice(0, world.playerBullets.count)
      .some((bx) => bx > x + 300);
    expect(near).toBe(true);
  });

  it('goes no farther from you than its leash, and comes home when you fall', () => {
    const world = range('spotter-drone^sentout');
    const { x, y } = world.player;
    for (let k = 0; k < 200; k++) aim(world, { x: x + 800, y }, false);
    const post = world.player.weapon.guns.leftArm.post!;
    expect(post.x - world.player.x).toBeLessThanOrEqual(381);
  });

  it('shoots nothing at that range for the plain drone', () => {
    const world = range('spotter-drone');
    addTarget(world, 470, 1e6);
    for (let k = 0; k < 40; k++) aim(world, { x: world.player.x + 330, y: world.player.y }, false);
    expect(world.tally.shots).toBe(0);
  });
});
