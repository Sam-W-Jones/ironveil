import { describe, expect, it } from 'vitest';
import type { Rect } from '../../src/data/schemas';
import { putPart } from '../../src/sim/build';
import { spawnBullet } from '../../src/sim/bullets';
import { dashesLeft } from '../../src/sim/dash';
import { quarryOf } from '../../src/sim/decoys';
import { isOverheated } from '../../src/sim/heat';
import { isInvulnerable, NO_INPUT, type PlayerInput } from '../../src/sim/player';
import { emptyRoom } from '../../src/sim/room';
import { statsOf, step, type World } from '../../src/sim/world';
import { openRoom } from './foes';
import { strip } from './oddParts';
import { addTarget, hold, right } from './shootingRange';

/** What the upgrades in src/data/upgrades/legs.json do, each as its line says. */

/** A quiet room, you in its middle on these legs, with the autocannon if `armed`. */
function room(legs: string, cover: Rect[] = [], armed = false): World {
  const world = openRoom({ cover, you: { x: 600, y: 450 } });
  strip(world);
  putPart(world.player.build, 'legs', legs);
  if (armed) putPart(world.player.build, 'rightArm', 'autocannon');
  return world;
}

/** Dashes right, and takes this many steps in all. */
function dashRight(world: World, steps = 13): void {
  step(world, { ...NO_INPUT, moveX: 1, dash: true });
  for (let k = 1; k < steps; k++) step(world, NO_INPUT);
}

/** The share of 20 seconds in which nothing could hit you, played this way. */
function safeShare(world: World, keys: (k: number) => Partial<PlayerInput>): number {
  let safe = 0;
  for (let k = 0; k < 1200; k++) {
    step(world, { ...NO_INPUT, ...keys(k) });
    if (isInvulnerable(world.player, statsOf(world))) safe += 1;
  }
  return safe / 1200;
}

describe('the biped legs’ stomp', () => {
  it('ends a dash in a stamp that clears bullets and shoves enemies back', () => {
    for (const legs of ['biped-legs^stomp', 'biped-legs']) {
      const world = room(legs);
      const near = addTarget(world, 190, 50);
      spawnBullet(world.enemyBullets, 700, 470, 0, 0, 5);
      const x = near.x;
      dashRight(world, 40);
      const stomps = legs.endsWith('stomp');
      expect(world.enemyBullets.count).toBe(stomps ? 0 : 1);
      expect(near.x - x).toBeCloseTo(stomps ? 80 : 0, 0);
      expect(world.tally.dashLandings).toBe(stomps ? 1 : 0);
    }
  });
});

describe('the biped legs’ kick-off', () => {
  const wall: Rect = { x: 660, y: 300, w: 40, h: 300 };

  it('springs a dash off a wall or cover it meets, and has it back in half the time', () => {
    for (const legs of ['biped-legs^kickoff', 'biped-legs']) {
      const world = room(legs, [wall]);
      const left = (): number => dashesLeft(world.player.dash, statsOf(world).dash);
      dashRight(world, 4);
      const springs = legs.endsWith('kickoff');
      expect(world.player.dash.sprung).toBe(springs ? 1 : 0);
      expect(world.player.dash.dirX).toBe(springs ? -1 : 1);
      for (let k = 0; k < 20; k++) step(world, NO_INPUT);
      expect(left()).toBe(0);
      // Half of the legs' 0.9 s, from where it sprang.
      for (let k = 0; k < 8; k++) step(world, NO_INPUT);
      expect(left()).toBe(springs ? 1 : 0);
    }
  });

  it('does not keep you out of reach beside a wall, however fast you dash at it', () => {
    const world = room('biped-legs^kickoff', [wall]);
    expect(safeShare(world, (k) => ({ moveX: 1, dash: k % 6 === 0 }))).toBeLessThan(0.6);
  });
});

describe('the hover legs’ wake', () => {
  it('leaves the floor burning behind a dash, and it burns what stands in it', () => {
    const world = room('hover-legs^wake');
    dashRight(world, 20);
    expect(world.fires.length).toBeGreaterThan(5);
    const inside = addTarget(world, 0, 100);
    inside.x = 700;
    for (let k = 0; k < 60; k++) step(world, NO_INPUT);
    expect(inside.harm).toBeGreaterThanOrEqual(2);
    expect(room('hover-legs').fires).toHaveLength(0);
  });
});

describe('the hover legs’ skate', () => {
  const press = (world: World, held: boolean, moveX = 1) =>
    step(world, { ...NO_INPUT, moveX, dash: false, dashHeld: held });

  it('does not end while dash is held: it runs on heat, and ends when you let go', () => {
    const world = room('hover-legs^skate');
    step(world, { ...NO_INPUT, moveX: 1, dash: true, dashHeld: true });
    for (let k = 0; k < 30; k++) press(world, true);
    const [x, heat] = [world.player.x, world.player.weapon.heat.value];
    for (let k = 0; k < 10; k++) press(world, true);
    expect(world.player.dash.skating).toBe(true);
    expect(world.player.x - x).toBeGreaterThan(60);
    expect(world.player.weapon.heat.value).toBeGreaterThan(heat + 5);
    expect(world.player.dash.spent).toBe(1);
    press(world, false, 0);
    expect(world.player.dash.skating).toBe(false);
  });

  it('steers with the keys, and is an ordinary dash for the legs that lack it', () => {
    const world = room('hover-legs^skate');
    step(world, { ...NO_INPUT, moveX: 1, dash: true, dashHeld: true });
    for (let k = 0; k < 25; k++) press(world, true);
    const y = world.player.y;
    for (let k = 0; k < 10; k++) step(world, { ...NO_INPUT, moveY: 1, dashHeld: true });
    expect(world.player.y - y).toBeGreaterThan(40);
    const plain = room('hover-legs');
    step(plain, { ...NO_INPUT, moveX: 1, dash: true, dashHeld: true });
    for (let k = 0; k < 60; k++) press(plain, true, 0);
    expect(plain.player.dash.skating).toBe(false);
    expect(Math.hypot(plain.player.vx, plain.player.vy)).toBeLessThan(1);
  });

  it('ends when the heat reaches the limit, and locks the arms', () => {
    const world = room('hover-legs^skate');
    step(world, { ...NO_INPUT, moveX: 1, dash: true, dashHeld: true });
    for (let k = 0; k < 400 && !isOverheated(world.player.weapon.heat); k++) press(world, true);
    expect(isOverheated(world.player.weapon.heat)).toBe(true);
    press(world, true);
    expect(world.player.dash.skating).toBe(false);
  });
});

describe('the siege legs’ planted', () => {
  /** Shots in a second of holding the trigger with the heat kept off. */
  const second = (world: World): number => {
    const before = world.tally.shots;
    for (let k = 0; k < 60; k++) {
      world.player.weapon.heat.value = 0;
      step(world, right(world, true));
    }
    return world.tally.shots - before;
  };

  it('fires much faster once you stand still, until you move', () => {
    const world = room('siege-legs^planted', [], true);
    const plain = room('siege-legs', [], true);
    for (let k = 0; k < 20; k++) step(world, NO_INPUT);
    // It builds up over the first moments, so the first second is slower than the next.
    const first = second(world);
    const next = second(world);
    expect(next / second(plain)).toBeCloseTo(2.2, 0);
    expect(first).toBeLessThan(next);
    // A step is enough to lose it.
    step(world, { ...right(world, true), moveX: 1 });
    expect(world.player.frame.still).toBe(0);
    expect(statsOf(world).quirks.planted).toBeDefined();
  });
});

describe('the siege legs’ breaker', () => {
  it('goes through crates, and hits what it runs into', () => {
    for (const legs of ['siege-legs^breaker', 'siege-legs']) {
      const world = room(legs);
      const crate = { x: 640, y: 420, w: 40, h: 60 };
      Object.assign(world.room, { crates: [crate] });
      emptyRoom(world);
      world.arena = { ...world.arena, cover: [crate], crates: [crate] };
      world.crates = [{ index: 0, rect: crate, damage: 0, sinceHit: null, sinceBroken: null }];
      const target = addTarget(world, 125, 50);
      dashRight(world, 14);
      const breaks = legs.endsWith('breaker');
      expect(world.arena.crates).toHaveLength(breaks ? 0 : 1);
      expect(target.harm).toBe(breaks ? 4 : 0);
    }
  });
});

describe('the sprint legs’ afterimage', () => {
  it('leaves a mech of light behind each dash, which enemies shoot at', () => {
    const world = room('sprint-legs^afterimage');
    dashRight(world, 8);
    expect(world.decoys).toHaveLength(1);
    expect(quarryOf(world)).toBe(world.decoys[0]);
    dashRight(world, 8);
    expect(world.decoys).toHaveLength(2);
    for (let k = 0; k < 200; k++) step(world, NO_INPUT);
    expect(world.decoys).toHaveLength(0);
    expect(quarryOf(world)).toBe(world.player);
  });
});

describe('the sprint legs’ cutting pass', () => {
  it('stays in reach of what is fired at you, though you dash about inside a boss', () => {
    const world = room('sprint-legs^cuttingpass');
    const boss = addTarget(world, 0, 1e6);
    Object.assign(boss, { def: { ...boss.def, radius: 34 } });
    const back = (k: number): Partial<PlayerInput> => {
      const moveX = boss.x >= world.player.x ? 1 : -1;
      return { moveX, dash: k % 6 === 0 };
    };
    expect(safeShare(world, back)).toBeLessThan(0.6);
    expect(boss.harm).toBeGreaterThan(100);
  });

  it('hurts what a dash goes through, and gives that dash back', () => {
    for (const legs of ['sprint-legs^cuttingpass', 'sprint-legs']) {
      const world = room(legs);
      const target = addTarget(world, 60, 50);
      dashRight(world, 10);
      const cuts = legs.endsWith('cuttingpass');
      expect(target.harm).toBe(cuts ? 3 : 0);
      // A quarter of a second from when it began.
      for (let k = 0; k < 6; k++) step(world, NO_INPUT);
      expect(dashesLeft(world.player.dash, statsOf(world).dash)).toBe(cuts ? 3 : 2);
    }
  });
});

describe('the quad legs’ leap', () => {
  const wall: Rect = { x: 690, y: 300, w: 40, h: 300 };

  it('is a jump over cover to where you aim, which nothing reaches on the way', () => {
    const world = room('quad-legs^leap', [wall]);
    world.invulnerable = false;
    const aimAt = { x: 850, y: 450 };
    step(world, { ...NO_INPUT, dash: true, aimAt, moveY: -1 });
    // A bullet that would have hit you half way.
    spawnBullet(world.enemyBullets, 700, 450, Math.PI, 0, 5);
    for (let k = 0; k < 40; k++) step(world, { ...NO_INPUT, aimAt });
    expect(world.player.x).toBeCloseTo(850, -1);
    expect(world.player.y).toBeCloseTo(450, -1);
    expect(world.tally.playerHits).toBe(0);
    const plain = room('quad-legs', [wall]);
    dashRight(plain, 30);
    expect(plain.player.x).toBeLessThan(690);
  });

  it('goes no farther than its reach, and not at all to a wall', () => {
    const world = room('quad-legs^leap');
    const aimAt = { x: 1100, y: 450 };
    step(world, { ...NO_INPUT, dash: true, aimAt });
    for (let k = 0; k < 40; k++) step(world, { ...NO_INPUT, aimAt });
    expect(world.player.x - 600).toBeLessThanOrEqual(310);
    expect(world.player.x - 600).toBeGreaterThan(200);
  });
});

describe('the quad legs’ turntable', () => {
  it('fires every volley behind you as well', () => {
    const world = room('quad-legs^turntable', [], true);
    hold(world, 20);
    const { playerBullets: b } = world;
    const ahead = [...b.vx.slice(0, b.count)].filter((v) => v > 0).length;
    const behind = [...b.vx.slice(0, b.count)].filter((v) => v < 0).length;
    expect(ahead).toBeGreaterThan(0);
    expect(behind).toBe(ahead);
    // The heat is for the shots you asked for.
    const plain = room('quad-legs', [], true);
    hold(plain, 20);
    expect(world.player.weapon.heat.value).toBe(plain.player.weapon.heat.value);
  });
});

describe('the crawler legs’ grinder', () => {
  /** A small enemy and a large one, both on top of you, and what they do to you. */
  function over(legs: string) {
    const world = room(legs);
    world.invulnerable = false;
    const small = addTarget(world, 0, 40);
    const large = addTarget(world, 0, 40);
    for (const enemy of [small, large]) Object.assign(enemy.def, { contactDamage: 1 });
    Object.assign(large.def, { radius: 18 });
    Object.assign(small, { x: world.player.x + 3, y: world.player.y });
    Object.assign(large, { x: world.player.x + 3, y: world.player.y });
    return { world, small, large };
  }

  it('hurts small enemies under the tracks, which cannot hurt you by touch', () => {
    const { world, small, large } = over('crawler-legs^grinder');
    // The large one is moved away, so that it takes no part.
    Object.assign(large, { x: 1000 });
    for (let k = 0; k < 60; k++) step(world, NO_INPUT);
    expect(small.harm).toBeGreaterThanOrEqual(6);
    expect(world.tally.playerHits).toBe(0);
    const plain = over('crawler-legs');
    Object.assign(plain.large, { x: 1000 });
    for (let k = 0; k < 60; k++) step(plain.world, NO_INPUT);
    expect(plain.small.harm).toBe(0);
    expect(plain.world.tally.playerHits).toBe(1);
  });

  it('leaves what is too large to drive over alone', () => {
    const { world, small, large } = over('crawler-legs^grinder');
    Object.assign(small, { x: 1000 });
    for (let k = 0; k < 30; k++) step(world, NO_INPUT);
    expect(large.harm).toBe(0);
    expect(world.tally.playerHits).toBe(1);
  });
});

describe('the crawler legs’ smoke screen', () => {
  it('hides you while you stand in the cloud: enemies go for where you went in', () => {
    const world = room('crawler-legs^smokescreen');
    dashRight(world, 20);
    expect(world.smoke).toHaveLength(1);
    expect(quarryOf(world)).toMatchObject({ x: 600, y: 450 });
    // Out of it, they find you again.
    for (let k = 0; k < 40; k++) step(world, { ...NO_INPUT, moveX: 1 });
    expect(quarryOf(world)).toBe(world.player);
    for (let k = 0; k < 400; k++) step(world, NO_INPUT);
    expect(world.smoke).toHaveLength(0);
  });
});
