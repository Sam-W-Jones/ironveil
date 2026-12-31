import { Color } from 'three';
import { describe, expect, it } from 'vitest';
import { putPart, type Build } from '../../src/sim/build';
import { spawnBullet } from '../../src/sim/bullets';
import { onKills } from '../../src/sim/hitQuirks';
import { NO_INPUT } from '../../src/sim/player';
import { statsOf, step, type World } from '../../src/sim/world';
import { openRoom } from './foes';
import { strip } from './oddParts';
import { addTarget, right } from './shootingRange';
import { noteMarks, show, type Laid } from './stages';

/**
 * What the upgrades of the cores and legs show of themselves on the stage: that
 * each can be seen when it is at work and not when it is not, where the fight
 * has it, and that all of it is in your bullets' colour.
 */

/** A quiet room and a mech with these parts, on a stage whose marks are noted. */
function shown(parts: Partial<Build>) {
  const world = openRoom({ you: { x: 600, y: 450 } });
  strip(world);
  for (const [slot, id] of Object.entries(parts)) putPart(world.player.build, slot as 'legs', id);
  const stage = show(world);
  const laid = noteMarks(stage.marks);
  /** The marks of one more step. */
  const look = (input = {}): Laid[] => {
    laid.length = 0;
    stage.play(1, input);
    return [...laid];
  };
  return { world, look, ...stage };
}
const arcs = (laid: Laid[]): Laid[] => laid.filter(({ kind }) => kind === 'arc');
const heatOf = (world: World) => world.player.weapon.heat;

describe('what a core shows of its heat', () => {
  it('makes your bullets wider the hotter a slow burn runs', () => {
    const { world, look } = shown({ core: 'fission-core^slowburn', rightArm: 'autocannon' });
    const halo = (heat: number): number => {
      heatOf(world).value = heat;
      world.playerBullets.count = 0;
      for (const gun of Object.values(world.player.weapon.guns)) gun.reload = 0;
      const { x } = { x: world.player.x };
      return Math.max(
        0,
        ...look(right(world, true))
          .filter((m) => m.kind === 'circle' && m.x > x)
          .map(({ reach }) => reach),
      );
    };
    const [cold, warm, hot] = [halo(0), halo(50), halo(90)];
    expect(cold).toBeLessThan(warm);
    expect(warm).toBeLessThan(hot);
  });

  it('lights a redline at the limit, and only there', () => {
    const { world, look } = shown({ core: 'overclocked-core^redline', rightArm: 'autocannon' });
    heatOf(world).value = 100;
    expect(arcs(look(right(world, true)))).toEqual([]);
    heatOf(world).value = 150;
    expect(arcs(look(right(world, true)))).toHaveLength(3);
  });

  it('fills three bars as a cold snap cools, and keeps them until the volleys are fired', () => {
    const { world, look, play } = shown({ core: 'cold-core^coldsnap', rightArm: 'autocannon' });
    expect(arcs(look())).toEqual([]);
    heatOf(world).value = 70;
    look(right(world, true));
    expect(arcs(look())).toHaveLength(3);
    play(120);
    expect(world.player.frame.triple.rightArm).toBe(true);
    expect(arcs(look())).toHaveLength(3);
    play(3, right(world, true));
    expect(arcs(look())).toEqual([]);
  });

  it('rings the air a cool core holds still, and puts an arc before each bullet in it', () => {
    const { world, look } = shown({ core: 'cold-core^stillair' });
    const { player, enemyBullets } = world;
    const traits = { damage: 1, range: Infinity, pierce: 0 };
    spawnBullet(enemyBullets, player.x + 80, player.y, Math.PI, 60, 4, traits);
    spawnBullet(enemyBullets, player.x + 400, player.y, Math.PI, 60, 4, traits);
    const cool = look();
    expect(cool.some(({ reach }) => reach === statsOf(world).quirks.stillAir!.radius)).toBe(true);
    expect(arcs(cool)).toHaveLength(1);
    expect(arcs(cool)[0]).toMatchObject({ x: enemyBullets.x[0], y: enemyBullets.y[0] });
    heatOf(world).value = 60;
    expect(look()).toEqual([]);
  });
});

describe('what a core shows of what it counts', () => {
  it('lights a part of a ring for each kill toward a pip, while one is missing', () => {
    const { world, look } = shown({ core: 'bastion-core^rebuild' });
    expect(arcs(look())).toEqual([]);
    world.player.armour.lost = 1;
    expect(arcs(look())).toHaveLength(6);
    onKills(world, statsOf(world), 6);
    look();
    expect(arcs(look())).toEqual([]);
  });

  it('counts a wager’s near misses, and a hit takes them away', () => {
    const { world, look } = shown({ core: 'skirmish-core^wager' });
    expect(arcs(look())).toEqual([]);
    world.player.frame.misses = 3;
    expect(arcs(look())).toHaveLength(6);
    world.invulnerable = false;
    spawnBullet(world.enemyBullets, world.player.x, world.player.y, 0, 0, 5);
    look();
    expect(arcs(look())).toEqual([]);
  });

  it('draws each plate a pip throws where it flies', () => {
    const { world, look } = shown({ core: 'bastion-core^shedplate' });
    world.invulnerable = false;
    spawnBullet(world.enemyBullets, world.player.x, world.player.y, 0, 0, 5);
    look();
    const { count } = world.playerBullets;
    expect(count).toBe(6);
    expect(look().filter(({ kind }) => kind === 'band')).toHaveLength(count);
  });

  it('runs a streak from what fell to you when a hunter’s dash comes back', () => {
    const { world, look, play } = shown({ core: 'skirmish-core^hunter' });
    play(1, { moveY: 1, dash: true });
    play(20);
    const fallen = addTarget(world, 150, 1);
    fallen.harm = 1;
    const [streak] = look().filter(({ kind }) => kind === 'band');
    expect(world.player.dash.spent).toBe(0);
    expect(streak).toMatchObject({ x: world.player.x, y: world.player.y });
    expect(streak!.reach).toBeGreaterThan(100);
  });
});

describe('what the legs show', () => {
  it('lifts the mech through a leap, and sets it down again', () => {
    const { world, mech, play } = shown({ legs: 'quad-legs^leap' });
    const aimAt = { x: 850, y: 450 };
    const height = (): number => mech.root.children[0]!.position.y;
    play(1, { aimAt, dash: true });
    let top = 0;
    for (let k = 0; k < 24; k++) {
      play(1, { aimAt });
      top = Math.max(top, height());
    }
    expect(top).toBeCloseTo(world.tuning.gear.leapRise, -1);
    play(5, { aimAt });
    expect(height()).toBe(0);
    expect(world.player.x).toBeCloseTo(850, 0);
  });

  it('rings the spot a leap comes down on, against a wall too', () => {
    const { world, marks, play } = shown({ legs: 'quad-legs^leap' });
    const { player, arena } = world;
    player.x = arena.floor.x + arena.floor.w - 120;
    const rings: { x: number; y: number }[] = [];
    const { onFloor } = marks;
    marks.onFloor = (x, y, radius, look, share) => {
      if (radius === 24) rings.push({ x, y });
      onFloor.call(marks, x, y, radius, look, share);
    };
    const aimAt = { x: player.x + 280, y: player.y + 60 };
    play(1, { aimAt, dash: true });
    rings.length = 0;
    play(10, { aimAt });
    expect(rings.length).toBeGreaterThan(5);
    const [first] = rings;
    play(30, { aimAt });
    expect(first!.x).toBeCloseTo(player.x, 0);
    expect(first!.y).toBeCloseTo(player.y, 0);
  });

  it('shows the bow of a dash that strikes, and the line of one that cuts', () => {
    for (const legs of ['siege-legs^breaker', 'sprint-legs^cuttingpass', 'sprint-legs']) {
      const { look, play } = shown({ legs });
      play(1, { moveX: 1, dash: true });
      const laid = look();
      expect(arcs(laid).length > 0, legs).toBe(legs.includes('^'));
      expect(
        laid.some(({ kind }) => kind === 'band'),
        legs,
      ).toBe(legs.includes('cutting'));
      play(60);
      expect(look(), legs).toEqual([]);
    }
  });

  it('stands a mech of light where they look for you, only while smoke hides you', () => {
    const { world, look, play } = shown({ legs: 'crawler-legs^smokescreen' });
    const { x, y } = world.player;
    play(1, { moveX: 1, dash: true });
    play(16);
    const there = (laid: Laid[]): Laid[] =>
      laid.filter((m) => m.kind === 'band' && m.x === x && m.y === y);
    expect(there(look())).toHaveLength(1);
    play(60, { moveX: 1 });
    expect(world.smoke).toHaveLength(1);
    expect(there(look())).toEqual([]);
  });
});

describe('all of it', () => {
  it('is your bullets’ colour, and none of it is there for a mech that is down', () => {
    const parts = { core: 'skirmish-core^wager', legs: 'sprint-legs^cuttingpass' };
    const { world, look, play } = shown(parts);
    world.player.frame.misses = 6;
    play(1, { moveX: 1, dash: true });
    const laid = look();
    expect(laid.length).toBeGreaterThan(6);
    const own = new Color(world.tuning.bullets.playerColor);
    own.multiplyScalar(1 / Math.max(own.r, own.g, own.b));
    for (const { colour } of laid) expect(colour).toBe(own.getHexString());
    play(60);
    world.player.armour.downFor = 0;
    step(world, NO_INPUT);
    expect(arcs(look())).toEqual([]);
  });
});
