import { describe, expect, it } from 'vitest';
import { putPart, type Build } from '../../src/sim/build';
import { spawnBullet } from '../../src/sim/bullets';
import { burningShare } from '../../src/sim/burn';
import type { Enemy } from '../../src/sim/enemy';
import { upgradedId } from '../../src/sim/madeParts';
import type { PlayerInput } from '../../src/sim/player';
import type { World } from '../../src/sim/world';
import { yourLooks } from '../../src/stage/yourLooks';
import { openRoom, put } from './foes';
import { strip } from './oddParts';
import { addTarget, right } from './shootingRange';
import { hex, noteMarks, show, type Laid } from './stages';

/**
 * What the upgrades of the arms show of themselves on the stage, and what an
 * enemy that burns does: that each can be seen while it is at work and not
 * otherwise, where the fight has it, and that all of it is in your bullets'
 * colour.
 */

/** A quiet room and a mech with these parts, on a stage whose marks are noted. */
function shown(parts: Partial<Build>) {
  const world = openRoom({ you: { x: 600, y: 450 } });
  strip(world);
  for (const [slot, id] of Object.entries(parts)) putPart(world.player.build, slot as 'legs', id);
  const stage = show(world);
  const laid = noteMarks(stage.marks);
  /** The marks of one more step, with the heat kept away. */
  const look = (input: Partial<PlayerInput> = {}): Laid[] => {
    laid.length = 0;
    world.player.weapon.heat.value = 0;
    stage.play(1, input);
    return [...laid];
  };
  return { world, look, ...stage };
}
const arcs = (laid: Laid[]): Laid[] => laid.filter(({ kind }) => kind === 'arc');
const bands = (laid: Laid[]): Laid[] => laid.filter(({ kind }) => kind === 'band');
const YOURS = (world: World): string => world.tuning.bullets.playerColor.slice(1);
/** How brightly a body's seams are lit. */
const seamsOf = ({ enemies }: ReturnType<typeof shown>, { x, y }: Enemy): number =>
  enemies.report().find((seen) => seen.x === x && seen.y === y)!.burning;

describe('what a shot shows of what it can do', () => {
  it('blows a cone out ahead of a slug, and trails the round, but not past the mech', () => {
    const plain = shown({ leftArm: 'scattergun' });
    expect(arcs(plain.look(right(plain.world, true)))).toEqual([]);
    const { world, look } = shown({ leftArm: 'scattergun^slug' });
    const first = look(right(world, true));
    expect(arcs(first).every(({ angle }) => Math.abs(angle) < 0.15)).toBe(true);
    expect(arcs(first).length).toBeGreaterThan(0);
    for (let k = 0; k < 6; k++) {
      const { playerBullets: rounds, player } = world;
      const tails = bands(look(right(world, false)));
      expect(tails.length).toBeGreaterThan(0);
      for (const { x, reach } of tails) {
        expect(x).toBeCloseTo(rounds.x[0]!, 5);
        expect(reach).toBeLessThanOrEqual(rounds.x[0]! - player.x + 30);
      }
    }
  });

  it('puts jaws before a pellet while it can still eat, and pops where one has eaten', () => {
    const { world, look } = shown({ leftArm: 'scattergun^flashload' });
    look(right(world, true));
    const { playerBullets: pellets, enemyBullets, player } = world;
    expect(arcs(look(right(world, false)))).toHaveLength(pellets.count);
    pellets.eats.fill(1);
    spawnBullet(enemyBullets, player.x + 110, player.y, Math.PI, 0, 5);
    for (let k = 0; k < 12 && enemyBullets.count > 0; k++) look(right(world, false));
    expect(world.tally.eaten).toBe(1);
    expect(world.tally.moments.eat).toBe(1);
    expect(arcs(look(right(world, false)))).toHaveLength(pellets.count - 1);
  });

  it('draws a beam as lines that stop at a wall, and lights where one sprang off it', () => {
    const { world, look } = shown({ leftArm: 'beam-cutter^mirrorcut' });
    const wall = { x: 700, y: 200, w: 60, h: 500 };
    world.arena = { ...world.arena, cover: [wall] };
    let sprung = 0;
    for (let k = 0; k < 40; k++) {
      const laid = look(right(world, true));
      for (const { x, angle, reach } of bands(laid)) {
        expect(x + Math.cos(angle) * reach).toBeLessThan(wall.x + 1);
      }
      sprung += laid.filter((m) => m.kind === 'circle' && Math.abs(m.x - wall.x) < 8).length;
    }
    expect(sprung).toBeGreaterThan(0);
  });

  it('widens the lines of a long burn the longer it stays on an enemy', () => {
    const { world, look } = shown({ leftArm: 'beam-cutter^longburn' });
    const target = addTarget(world, 120, 1e6);
    const width = (): number =>
      Math.max(...bands(look(right(world, true))).map(({ spread }) => spread));
    for (let k = 0; k < 4; k++) look(right(world, true));
    target.burn = 0;
    const cold = width();
    for (let k = 0; k < 90; k++) look(right(world, true));
    expect(target.burn).toBe(world.tuning.enemies.burnMost);
    expect(width()).toBeGreaterThan(cold * 2);
  });

  it('gives a tail to a bullet you sent back, and to none of an arm’s own', () => {
    const { world, look } = shown({ leftArm: 'arc-blade^parry' });
    spawnBullet(world.enemyBullets, world.player.x + 50, world.player.y, Math.PI, 60, 4);
    const { x } = (look(right(world, true)), { x: world.playerBullets.x[0]! });
    expect(world.tally.turned).toBe(1);
    const tails = bands(look(right(world, false))).filter((m) => m.x > x);
    expect(tails.length).toBeGreaterThan(0);
    for (const { angle } of tails) expect(Math.cos(angle)).toBeCloseTo(-1, 5);
    const plain = shown({ leftArm: 'autocannon' });
    plain.look(right(plain.world, true));
    expect(bands(plain.look(right(plain.world, false)))).toEqual([]);
  });
});

describe('what a slow arm shows of coming ready', () => {
  it('a ring at its muzzle as it is there, and rings that close on you when a dash makes it so', () => {
    const { world, look } = shown({ leftArm: 'charge-lance^quickdraw' });
    const rings = (laid: Laid[]): Laid[] =>
      laid.filter((m) => m.kind === 'circle' && Math.hypot(m.x - world.player.x, m.y - 450) < 1);
    for (let k = 0; k < 20; k++) expect(rings(look(right(world, true)))).toEqual([]);
    const first = rings(look(right(world, false, { dash: true, moveX: 1 })));
    const next = rings(look(right(world, false)));
    expect(first.length).toBeGreaterThan(0);
    expect(next[0]!.reach).toBeLessThan(first[0]!.reach);
  });

  it('studs a thunderhead that is ready, and draws the ring it bursts into', () => {
    const { world, look } = shown({ leftArm: 'charge-lance^thunderhead' });
    const target = addTarget(world, 200, 1e6);
    // All but the ring of its wait, which is round the point you aim at.
    const arcs = (laid: Laid[]): Laid[] =>
      laid.filter(({ kind, x }) => kind === 'arc' && x !== world.player.gear.aimAt?.x);
    expect(arcs(look(right(world, false)))).toHaveLength(8);
    let laid = look(right(world, true));
    expect(arcs(laid)).toEqual([]);
    const { playerBullets: bolts } = world;
    for (let k = 0; k < 40 && bolts.count < 2; k++) look(right(world, false));
    laid = look(right(world, false));
    // One piece of the ring to each of the shots it is made of, all about where it struck.
    expect(arcs(laid).length).toBeGreaterThanOrEqual(bolts.count);
    for (const { x, y } of arcs(laid)) {
      expect(Math.hypot(x - target.x, y - target.y)).toBeLessThan(target.def.radius + 40);
    }
  });
});

describe('what a drone and a missile show', () => {
  it('keeps the mark on an enemy until the missile is there', () => {
    const { world, look } = shown({ leftArm: 'missile-pod^painted' });
    const target = addTarget(world, 300, 1e6);
    const marked = (laid: Laid[]): boolean =>
      laid.some((m) => m.kind === 'circle' && m.x === target.x && m.reach > target.def.radius);
    const at = { ...right(world, true), aimAt: { x: target.x, y: target.y } };
    for (let k = 0; k < 14; k++) look(at);
    expect(marked(look(at))).toBe(true);
    look({ ...at, fire: false });
    expect(world.player.weapon.guns.leftArm.marks).toEqual([]);
    expect(marked(look({ ...at, fire: false }))).toBe(true);
    for (let k = 0; k < 150 && world.playerBullets.count > 0; k++) look({ ...at, fire: false });
    expect(target.harm).toBeGreaterThan(0);
    expect(marked(look({ ...at, fire: false }))).toBe(false);
  });

  it('ties you to a drone you sent out', () => {
    const { world, look } = shown({ leftArm: 'spotter-drone^sentout' });
    expect(bands(look(right(world, false)))).toEqual([]);
    for (let k = 0; k < 40; k++) look(right(world, false));
    const [thread] = bands(look(right(world, false)));
    const { post } = world.player.weapon.guns.leftArm;
    expect(thread!.x + thread!.reach).toBeCloseTo(post!.x, 0);
  });
});

describe('an enemy that burns', () => {
  it('glows from its seams the hotter it burns, and cools when you stop', () => {
    const stage = shown({ leftArm: 'beam-cutter^longburn' });
    const { world, look } = stage;
    const target = addTarget(world, 120, 1e6);
    look(right(world, false));
    expect(seamsOf(stage, target)).toBe(0);
    const seen: number[] = [];
    for (let k = 0; k < 90; k++) {
      look(right(world, true));
      if (k % 30 === 29) seen.push(seamsOf(stage, target));
    }
    expect(seen[0]).toBeGreaterThan(0.1);
    expect(seen[2]).toBeGreaterThan(seen[0]!);
    for (let k = 0; k < 150; k++) look(right(world, false));
    expect(seamsOf(stage, target)).toBe(0);
  });

  it('does so on floor that is alight, but not above it', () => {
    const stage = shown({ leftArm: 'autocannon' });
    const { world, look } = stage;
    const walks = put(world, 'husk', { x: 900, y: 450 });
    const flies = put(world, 'gnat', { x: 900, y: 480 });
    const cold = put(world, 'husk', { x: 300, y: 450 });
    world.fires.push({ x: 900, y: 460, radius: 60, age: 0, steps: 600, damage: 1, every: 30 });
    for (let k = 0; k < 5; k++) look();
    expect(seamsOf(stage, walks)).toBeGreaterThan(0.1);
    expect(seamsOf(stage, flies)).toBe(0);
    expect(seamsOf(stage, cold)).toBe(0);
  });

  it('does not hand its heat to the next enemy in its body', () => {
    const stage = shown({ leftArm: 'beam-cutter^longburn' });
    const { world, look } = stage;
    const first = put(world, 'husk', { x: 720, y: 450 });
    first.sinceHit = 0;
    first.burn = world.tuning.enemies.burnMost;
    look();
    expect(seamsOf(stage, first)).toBeGreaterThan(0.1);
    world.enemies.length = 0;
    look();
    const next = put(world, 'husk', { x: 720, y: 450 });
    look();
    expect(seamsOf(stage, next)).toBe(0);
  });

  it('counts as burning for no longer than the next shot still adds to it', () => {
    const { enemies } = openRoom().tuning;
    const { burnMost } = enemies;
    expect(burningShare({ burn: burnMost, sinceHit: 0 }, enemies)).toBe(1);
    expect(burningShare({ burn: burnMost / 2, sinceHit: 0 }, enemies)).toBeCloseTo(0.5);
    expect(burningShare({ burn: burnMost, sinceHit: 600 }, enemies)).toBe(0);
    expect(burningShare({ burn: burnMost, sinceHit: null }, enemies)).toBe(0);
  });
});

describe('all of it', () => {
  it('is in your bullets’ colour, where your shells land too', () => {
    const { upgrades, parts } = openRoom().content;
    const upgraded = [...upgrades.values()]
      .filter(({ part }) => parts.get(part)!.slot === 'arm')
      .map(({ id, part }) => upgradedId(part, id));
    expect(upgraded.length).toBeGreaterThanOrEqual(20);
    for (const leftArm of upgraded) {
      const { world, look } = shown({ leftArm });
      addTarget(world, 160, 1e6);
      const seen = new Set<string>();
      // A beam is the same colour, and white at its hottest.
      const heart = hex(yourLooks()(world.tuning).heart);
      for (let k = 0; k < 100; k++) {
        const input = right(world, k % 90 < 80, { dash: k === 30, moveX: k === 30 ? 1 : 0 });
        for (const { colour } of look(input)) seen.add(colour);
      }
      expect(
        [...seen].filter((colour) => colour !== YOURS(world) && colour !== heart),
        leftArm,
      ).toEqual([]);
    }
  });
});
