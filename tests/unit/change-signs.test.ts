import { describe, expect, it } from 'vitest';
import { addEnemy } from '../../src/sim/spawning';
import type { Enemy } from '../../src/sim/enemies';
import { backShare, turnRateOf } from '../../src/sim/turning';
import { swapShare } from '../../src/sim/pair';
import { enemyContext, type World } from '../../src/sim/world';
import { between, openRoom, put } from './foes';
import { noteMarks, show, type Laid } from './stages';

/** The signs of what is about to change, and the marks the last bosses add to a lane (plan, Phase 10). */

/** Everything laid at the bullets' height for the world as it is now. */
function laidIn(world: World): Laid[] {
  const stage = show(world);
  const laid = noteMarks(stage.marks);
  stage.draw();
  return laid;
}

/** A boss in an open room that does nothing until it is told to. */
function boss(id: string, phase: number): { world: World; enemy: Enemy } {
  const world = openRoom({ you: { x: 200, y: 700 } });
  const enemy = put(world, id, { x: 600, y: 450 }, { idle: -1e9 });
  enemy.phase = phase;
  return { world, enemy };
}

describe('the sign that one is about to turn back', () => {
  it('shows only in the last part of each stretch, and grows the way it will go next', () => {
    const { world, enemy } = boss('turnstile', 1);
    const tipOf = (): number => {
      const arcs = laidIn(world).filter(({ kind }) => kind === 'arc');
      if (arcs.length === 0) return 0;
      // How far from the way it faces the arrow from in front of it reaches, on the side it will go.
      return Math.max(...arcs.map(({ spread }) => 2 * spread));
    };
    enemy.turn = 1;
    enemy.legLeft = 100;
    expect(backShare(enemy)).toBeNull();
    expect(tipOf()).toBe(0);
    const reached = [50, 25, 1].map((left) => {
      enemy.legLeft = left;
      return tipOf();
    });
    expect(reached[0]!).toBeGreaterThan(0);
    expect(reached[1]!).toBeGreaterThan(reached[0]!);
    expect(reached[2]!).toBeGreaterThan(reached[1]!);
    const { turnSignMs } = world.tuning.telegraph;
    expect(reached[2]!).toBeCloseTo((turnRateOf(enemy) * turnSignMs) / 1000, 1);
    for (const turn of [1, -1] as const) {
      enemy.turn = turn;
      const arcs = laidIn(world).filter(({ kind }) => kind === 'arc');
      // It lies on the side it will turn to: the other from the one it turns to now.
      for (const { angle } of arcs) expect(Math.sign(between(angle!, enemy.facing))).toBe(-turn);
    }
  });

  it('comes from every stream it is firing, off the bullets as they lie now', () => {
    const { world, enemy } = boss('turnstile', 1);
    enemy.legLeft = 10;
    const three = world.content.patterns.get('turnstile-three')!;
    enemy.emitter.pattern = three;
    const arcs = laidIn(world).filter(({ kind }) => kind === 'arc');
    for (const reach of new Set(arcs.map((arc) => arc.reach))) {
      const ways = arcs.filter((arc) => arc.reach === reach).map(({ angle }) => angle);
      expect(new Set(ways).size).toBe(three.bulletsPerVolley);
    }
    // Farther out, the bullets were fired longer ago, when it faced another way.
    const from = arcs.map(({ angle, spread }) => angle + enemy.turn * spread);
    const out = (arcs[1]!.reach - arcs[0]!.reach) / three.speed;
    expect(between(from[1]!, from[0]!)).toBeCloseTo(-enemy.turn * turnRateOf(enemy) * out, 6);
  });
});

describe('the sign that a pair is about to change places', () => {
  it('is a light that goes from each to the other, and a ring round both', () => {
    const world = openRoom({ you: { x: 600, y: 800 } });
    addEnemy(world.spawner, 'twain', world.enemies, enemyContext(world));
    const [first, second] = world.enemies as [Enemy, Enemy];
    Object.assign(first, { x: 400, y: 300, prevX: 400, prevY: 300, age: 1e4 });
    Object.assign(second, { x: 800, y: 300, prevX: 800, prevY: 300, age: 1e4 });
    const { pair } = first;
    expect(swapShare(first)).toBeNull();
    expect(laidIn(world).filter(({ kind }) => kind === 'band')).toEqual([]);
    pair!.sign = 12;
    const share = swapShare(first)!;
    const { swapDot } = world.tuning.telegraph;
    const laid = laidIn(world);
    const dots = laid.filter(({ kind, reach }) => kind === 'circle' && reach === swapDot);
    expect(dots.map(({ x }) => x).sort((a, b) => a - b)).toEqual(
      [400 + 400 * share, 800 - 400 * share].map((x) => expect.closeTo(x, 6) as number),
    );
    const [line] = laid.filter(({ kind }) => kind === 'band');
    expect(line).toMatchObject({ y: 300, angle: 0 });
    expect(line!.x).toBeCloseTo(400 + first.def.radius, 6);
    expect(line!.reach).toBeCloseTo(400 - 2 * first.def.radius, 6);
    const rings = laid.filter(({ kind, reach }) => kind === 'circle' && reach > first.def.radius);
    expect(new Set(rings.map(({ x }) => x))).toEqual(new Set([400, 800]));
  });
});

describe('a warning of more than one thing', () => {
  it('shows a line along each stream of a volley', () => {
    const { world, enemy } = boss('turnstile', 0);
    enemy.idle = 1e6;
    enemy.next = 0;
    const stage = show(world);
    stage.play(20);
    const { angle, more } = enemy.warning!;
    const laid = noteMarks(stage.marks);
    stage.draw();
    const ways = laid.filter(({ kind }) => kind === 'band').map(({ angle: way }) => way);
    expect(new Set(ways)).toEqual(new Set([angle, more![0]!.angle]));
  });

  it('shows a dot for each bullet a charge will leave, and a ring where something comes back', () => {
    const { world, enemy } = boss('drover', 2);
    enemy.idle = 1e6;
    enemy.next = 0;
    const stage = show(world);
    stage.play(20);
    const { angle, length, trail, bursts } = enemy.warning!;
    expect(bursts).toBe(true);
    const laid = noteMarks(stage.marks);
    stage.draw();
    const { trailDot } = world.tuning.telegraph;
    const dots = laid.filter(({ kind, reach }) => kind === 'circle' && reach === trailDot);
    expect(dots).toHaveLength(Math.floor(length / trail!.everyPx));
    dots.forEach(({ x, y }, i) => {
      const out = trail!.everyPx * (i + 1);
      expect(x).toBeCloseTo(enemy.x + Math.cos(angle) * out, 6);
      expect(y).toBeCloseTo(enemy.y + Math.sin(angle) * out, 6);
    });
    const end = { x: enemy.x + Math.cos(angle) * length, y: enemy.y + Math.sin(angle) * length };
    const rings = laid.filter(
      ({ kind, x, y }) => kind === 'circle' && Math.hypot(x - end.x, y - end.y) < 1e-6,
    );
    expect(rings.length).toBeGreaterThan(0);
  });
});
