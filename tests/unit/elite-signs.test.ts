import { describe, expect, it } from 'vitest';
import { SIGN_IDS } from '../../src/data/modelIds';
import { createEnemy, type Enemy } from '../../src/sim/enemies';
import { mayPair } from '../../src/sim/elites';
import { healthOf } from '../../src/sim/enemy';
import type { World } from '../../src/sim/world';
import { show } from './stages';
import { makeWorld } from './worlds';

/** Which trait an elite has must be told by the shape at its feet and how it moves (plan, Phase 7). */

/** A mark of a sign: a whole ring, a part of one, or a line, and where its middle is from the enemy's feet. */
interface Mark {
  readonly kind: 'ring' | 'arc' | 'line';
  readonly radius: number;
  readonly x: number;
  readonly y: number;
}

/** An empty room with one enemy, and the marks of its sign in each frame. */
function signed(
  trait: string | readonly string[] | undefined,
  prepare: (enemy: Enemy, world: World) => void = () => {},
) {
  const world = makeWorld(1, 0);
  world.arena = { ...world.arena, cover: [] };
  world.invulnerable = true;
  // Legs that raise no dust where they stand, so that every mark is the enemy's.
  world.player.build.legs = 'quad-legs';
  const { content, player } = world;
  Object.assign(player, { x: 200, y: 400, prevX: 200, prevY: 400 });
  const enemy = createEnemy(900, content.enemies.get('husk')!, { x: 700, y: 400 }, 0, world.rng, {
    traits: [trait ?? []].flat().map((id) => content.elites.get(id)!),
  });
  enemy.age = 10_000;
  world.enemies.push(enemy);
  prepare(enemy, world);
  const stage = show(world);
  const marks: Mark[] = [];
  const { onFloor, floorArc, floorLine } = stage.marks;
  stage.marks.onFloor = (x, y, radius, look, share) => {
    // Its shadow is a full disc.
    if (look.hole) marks.push({ kind: 'ring', radius, x: 0, y: 0 });
    onFloor.call(stage.marks, x, y, radius, look, share);
  };
  stage.marks.floorArc = (...mark) => {
    marks.push({ kind: 'arc', radius: mark[4], x: 0, y: 0 });
    floorArc.apply(stage.marks, mark);
  };
  stage.marks.floorLine = (...mark) => {
    const [, , ax, ay, bx, by] = mark;
    marks.push({ kind: 'line', radius: 0, x: (ax + bx) / 2, y: (ay + by) / 2 });
    floorLine.apply(stage.marks, mark);
  };
  /** The next `count` frames, the clock moving on by itself. */
  const frames = (count: number): Mark[][] =>
    Array.from({ length: count }, () => {
      marks.length = 0;
      world.tick += 1;
      stage.draw();
      return [...marks];
    });
  return { enemy, world, frames };
}

const kinds = (frame: readonly Mark[]): string => frame.map(({ kind }) => kind).join();
const shape = (frame: readonly Mark[]): string => JSON.stringify(frame);

describe('an elite’s sign', () => {
  it('is worn by elites, and by no other', () => {
    expect(signed(undefined).frames(3).flat()).toEqual([]);
    for (const trait of makeWorld(1, 0).content.elites.keys()) {
      for (const frame of signed(trait).frames(30)) expect(frame.length, trait).toBeGreaterThan(0);
    }
  });

  it('is one of its own for each trait in the game, and every sign there is belongs to one', () => {
    const traits = [...makeWorld(1, 0).content.elites.values()];
    expect(new Set(traits.map(({ sign }) => sign)).size).toBe(traits.length);
    expect(traits.map(({ sign }) => sign).sort()).toEqual([...SIGN_IDS].sort());
  });

  it('is two rings that hold still, for one with more armour', () => {
    const [first, ...rest] = signed('plated').frames(60);
    expect(kinds(first!)).toBe('ring,ring');
    for (const frame of rest) expect(shape(frame)).toBe(shape(first!));
  });

  it('is a jagged ring that keeps jumping, for one that fires more often', () => {
    const frames = signed('overcharged').frames(60);
    for (const frame of frames)
      expect(new Set(frame.map(({ kind }) => kind))).toEqual(new Set(['line']));
    expect(new Set(frames.map(shape)).size).toBeGreaterThan(5);
    // It goes all the way round.
    const ways = frames[0]!.map(({ x, y }) => Math.floor(Math.atan2(y, x) / (Math.PI / 2)));
    expect(new Set(ways).size).toBe(4);
  });

  it('is streaks behind one that is swift, whether it moves or not, and longer when it does', () => {
    const still = signed('swift').frames(20).flat();
    // It faces right, so they lie to its left.
    for (const { kind, x } of still) {
      expect(kind).toBe('line');
      expect(x).toBeLessThan(0);
    }
    const run = signed('swift');
    const flown = Array.from({ length: 60 }, () => {
      run.enemy.prevY = run.enemy.y;
      run.enemy.y -= 2.4;
      return run.frames(1)[0]!;
    });
    const last = flown.at(-1)!;
    for (const { y } of last) expect(y).toBeGreaterThan(0);
    const furthest = (all: readonly Mark[]): number =>
      Math.max(...all.map((m) => Math.hypot(m.x, m.y)));
    expect(furthest(flown.slice(-20).flat())).toBeGreaterThan(furthest(still) + 5);
  });

  it('is a broken ring that beats, and faster as its health falls, for one that will burst', () => {
    const beats = (lost: number): number => {
      const { enemy, frames } = signed('volatile');
      enemy.harm = healthOf(enemy) * lost;
      const radii = frames(600).map((frame) => {
        expect(kinds(frame)).toBe('arc,arc,arc');
        return frame[0]!.radius;
      });
      return radii.filter((radius, i) => radius > (radii[i - 1] ?? radius) + 1).length;
    };
    const [whole, hurt, dying] = [beats(0), beats(0.5), beats(0.95)];
    expect(whole).toBeGreaterThan(5);
    expect(hurt).toBeGreaterThan(whole);
    expect(dying).toBeGreaterThan(hurt);
    // Three a second at the most, so that it is no strobe.
    expect(dying).toBeLessThanOrEqual(30);
  });

  it('are two for one with two traits, laid the same whichever came first', () => {
    const traits = [...makeWorld(1, 0).content.elites.values()];
    const twos = traits.flatMap((a, i) =>
      traits
        .slice(i + 1)
        .filter((b) => mayPair(a, b))
        .map((b) => [a.id, b.id]),
    );
    expect(twos.length).toBeGreaterThan(3);
    const sorted = (frame: readonly Mark[]): string[] =>
      frame.map((mark) => JSON.stringify(mark)).sort();
    const looks = twos.map((two) => {
      const [one, other] = [signed(two), signed([...two].reverse())].map(({ frames }) =>
        frames(20),
      );
      expect(other!.map(sorted), two.join()).toEqual(one!.map(sorted));
      return shape(one!.flat());
    });
    expect(new Set(looks).size).toBe(twos.length);
  });
});
