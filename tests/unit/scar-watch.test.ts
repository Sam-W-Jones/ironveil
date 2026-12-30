import { describe, expect, it } from 'vitest';
import { tuning } from '../../src/config/tuning';
import { loadBuiltInContent } from '../../src/data/content';
import { createWorld, statsOf, type World } from '../../src/sim/world';
import { FightMarks } from '../../src/stage/fightMarks';
import { spaceOf } from '../../src/stage/fightStage';
import type { Moment } from '../../src/stage/moment';
import { chargeEnded, scarMachine, scorchShell, Strikes } from '../../src/stage/scarWatch';

/** What the fight makes the floor remember: which events leave a mark, and how big. */

const content = loadBuiltInContent();
const space = spaceOf(tuning.stage);

/** One frame of a sandbox fight, ready for events to be shown in. */
function frame(): { moment: Moment; world: World; marks: FightMarks } {
  const world = createWorld({ seed: 1, tuning: structuredClone(tuning), content });
  const marks = new FightMarks(space);
  const moment: Moment = {
    world,
    stats: statsOf(world),
    tuning: world.tuning,
    space,
    marks,
    alpha: 1,
    time: 1,
    dt: 1 / 60,
    mesh: { shadow: false, decals: false },
  };
  marks.begin(1 / 60, world.tuning.sparks);
  marks.scars.begin(world, space, 1 / 60);
  return { moment, world, marks };
}

/** The half width of the square of the mark in slot `i`, in stage pixels along x and in all. */
const reachOf = (marks: FightMarks, i: number): number =>
  marks.scars.mesh.geometry.getAttribute('across').getX(i) ** 2 +
  marks.scars.mesh.geometry.getAttribute('across').getZ(i) ** 2;

describe('what a machine leaves where it dies', () => {
  const middle = { x: 480, y: 330 };

  it('is a scorch, larger for a larger machine and largest for a boss, with pieces round it', () => {
    const sizes = [9, 24, 46].map((radius, i) => {
      const { moment, marks } = frame();
      scarMachine(moment, middle.x + i, middle.y, radius, '#d8a27c', radius > 40);
      // The scorch is the first mark in the ring of large ones.
      return { reach: reachOf(marks, 0), marks: marks.scars.report().live };
    });
    expect(sizes[1]!.reach).toBeGreaterThan(sizes[0]!.reach);
    expect(sizes[2]!.reach).toBeGreaterThan(sizes[1]!.reach);
    for (const { marks } of sizes) expect(marks).toBeGreaterThan(1);
  });

  it('puts its pieces only where the floor is open', () => {
    const { moment, world, marks } = frame();
    const block = world.arena.cover[0]!;
    const [x, y] = [block.x + block.w / 2, block.y + block.h / 2];
    scarMachine(moment, x, y, 30, '#d8a27c', false);
    const middles = marks.scars.mesh.geometry.getAttribute('middle');
    const live = marks.scars.report().live;
    expect(live).toBeGreaterThan(0);
    for (let i = 1; i < live; i++) {
      // Stage z is the room's y over the cosine of the tilt.
      const roomY = middles.getZ(i) * Math.cos(space.tilt);
      const inBlock =
        middles.getX(i) > block.x &&
        middles.getX(i) < block.x + block.w &&
        roomY > block.y &&
        roomY < block.y + block.h;
      expect(inBlock).toBe(false);
    }
  });

  it('is the same each time', () => {
    const dump = (): number[] => {
      const { moment, marks } = frame();
      scarMachine(moment, middle.x, middle.y, 14, '#c3cc84', false);
      return Array.from(marks.scars.mesh.geometry.getAttribute('middle').array.slice(0, 30));
    };
    expect(dump()).toEqual(dump());
  });
});

describe('where a shell lands and a charge ends', () => {
  it('scorches under a shell, as far across as its circle is wide', () => {
    const reach = (radius: number): number => {
      const { world, marks } = frame();
      scorchShell(marks.scars, world.tuning, 500, 300, radius);
      expect(marks.scars.report().live).toBe(1);
      return Math.sqrt(reachOf(marks, 0));
    };
    // The same place gives the same turn, so the sizes keep their ratio.
    expect(reach(130) / reach(65)).toBeCloseTo(2, 5);
  });

  it('marks a charge only if it ended against something solid', () => {
    const { moment, world, marks } = frame();
    const block = world.arena.cover[0]!;
    const radius = 14;
    const enemy = (x: number, y: number) => ({ x, y, def: { radius } }) as never;
    chargeEnded(moment, enemy(block.x - radius - 2, block.y + block.h / 2));
    expect(marks.scars.report().live).toBe(1);
    chargeEnded(moment, enemy(block.x - 200, block.y + block.h / 2 + 40));
    expect(marks.scars.report().live).toBe(1);
  });
});

describe('a shot that strikes something solid', () => {
  const strike = (world: World, x: number) =>
    world.impacts.push({ x, y: 60, angle: -Math.PI / 2, side: 'player', age: 1 });

  it('is shown once, whatever the number of frames that see it', () => {
    const { moment, world, marks } = frame();
    const strikes = new Strikes();
    for (let i = 0; i < 40; i++) strike(world, 100 + i * 13);
    strikes.take(moment);
    const first = marks.scars.report().live;
    // About as many pocks as the chance says, a few of forty.
    expect(first).toBeGreaterThan(5);
    expect(first).toBeLessThan(40);
    strikes.take(moment);
    expect(marks.scars.report().live).toBe(first);
  });

  it('is shown the same way each time', () => {
    const live = (): number => {
      const { moment, world, marks } = frame();
      for (let i = 0; i < 40; i++) strike(world, 100 + i * 13);
      new Strikes().take(moment);
      return marks.scars.report().live;
    };
    expect(live()).toBe(live());
  });

  it('shows nothing when the clock jumped, since the chips would fly for no one', () => {
    const { moment, world, marks } = frame();
    strike(world, 300);
    new Strikes().take({ ...moment, dt: 0 });
    expect(marks.scars.report().live).toBe(0);
  });
});
