import { describe, expect, it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import { loadBuiltInContent } from '../../src/data/content';
import { bake } from '../../src/models/bake';
import { Kit } from '../../src/models/kit';
import { SIDES } from '../../src/sim/map';
import { resumeRun, takeSnapshot } from '../../src/sim/snapshot';
import { DoorActors } from '../../src/stage/doorActors';
import { addDoorBar, barLines, barTop, openingOf } from '../../src/stage/doorBarForms';
import { flareOf, rattleOf, slamPosition, slamRank } from '../../src/stage/doorTimes';
import type { DoorSize } from '../../src/stage/fixtureForms';
import { spaceOf } from '../../src/stage/fightStage';
import type { Moment } from '../../src/stage/moment';
import type { World } from '../../src/sim/world';
import { goTo, makeRun, roomOf, wait, win } from './runWorlds';

const { fixtures, run: timing, stage } = defaultTuning();

describe('the bars of a door slamming', () => {
  const meet = timing.barMs;
  const at = (ms: number) => slamPosition(ms, meet, fixtures.barDamping);

  it('start in their posts, and are not moving yet', () => {
    expect(at(0)).toBe(0);
    expect(at(-50)).toBe(0);
    expect(at(2)).toBeLessThan(0.01);
  });

  it('meet when the tuning says, and go a little past, and settle', () => {
    expect(at(meet - 1)).toBeLessThan(1);
    expect(at(meet + 1)).toBeGreaterThan(0.99);
    const peak = Math.max(...Array.from({ length: 400 }, (_, i) => at(i)));
    // About a tenth past, never more than a fifth, never none.
    expect(peak).toBeGreaterThan(1.03);
    expect(peak).toBeLessThan(1.2);
    expect(Math.abs(at(1500) - 1)).toBeLessThan(0.002);
  });

  it('close in without going back before they meet', () => {
    let last = 0;
    for (let ms = 0; ms <= meet; ms += 2) {
      expect(at(ms)).toBeGreaterThanOrEqual(last);
      last = at(ms);
    }
  });

  it('go one door after another: the one you came by first, then the rest in the order of the sides', () => {
    expect(SIDES.map((side) => slamRank(side, null, SIDES))).toEqual([0, 1, 2, 3]);
    expect(slamRank('south', 'south', SIDES)).toBe(0);
    expect(SIDES.filter((s) => s !== 'south').map((s) => slamRank(s, 'south', SIDES))).toEqual([
      1, 2, 3,
    ]);
    // All the doors are shut well inside the room lighting up and the fight's delay.
    const last = timing.slamMs + 3 * fixtures.slamGapMs + meet;
    expect(last).toBeLessThan(timing.darkInMs + timing.fightDelayMs);
  });
});

describe('the rattle of a push', () => {
  it('swings a few times and dies away, never more than once at full', () => {
    const swing = Array.from({ length: 33 }, (_, i) => rattleOf(i * 10, fixtures.knockMs));
    expect(Math.max(...swing.map(Math.abs))).toBeLessThanOrEqual(1);
    expect(swing.some((x) => x > 0.1) && swing.some((x) => x < -0.1)).toBe(true);
    expect(rattleOf(fixtures.knockMs, fixtures.knockMs)).toBe(0);
    expect(rattleOf(-1, fixtures.knockMs)).toBe(0);
  });

  it('flares at the push and fades, the same way for all', () => {
    expect(flareOf(0, fixtures.knockMs)).toBe(1);
    expect(flareOf(fixtures.knockMs / 2, fixtures.knockMs)).toBeLessThan(0.5);
    expect(flareOf(fixtures.knockMs, fixtures.knockMs)).toBe(0);
    expect(flareOf(-1, fixtures.knockMs)).toBe(0);
  });
});

describe('the shape of the bars', () => {
  const height = stage.planeHeight / 40;
  const sizes: DoorSize[] = [
    { length: 96 / 40, height, thick: 0.9, long: true },
    { length: 96 / 40, height, thick: 0.9, long: false },
  ];

  function shut(size: DoorSize) {
    const boxes = ([-1, 1] as const).map((side) => {
      const kit = new Kit(1);
      addDoorBar(kit, size, side);
      const { geometry } = bake(kit);
      geometry.computeBoundingBox();
      return geometry.boundingBox!;
    });
    return boxes;
  }

  it.each(sizes)(
    'reach across the whole opening, and stand out of the wall: long $long',
    (size) => {
      const [a, b] = shut(size);
      const along = size.long ? 'x' : 'z';
      const half = openingOf(size) / 2;
      // Each reaches its post (and into it), and they stop a lamp's width apart in the middle.
      expect(a!.min[along]).toBeLessThan(-half);
      expect(b!.max[along]).toBeGreaterThan(half);
      expect(b!.min[along] - a!.max[along]).toBeGreaterThan(0.1);
      expect(b!.min[along] - a!.max[along]).toBeLessThan(0.3);
      // Higher than the wall, and deeper than its face.
      expect(Math.max(a!.max.y, b!.max.y)).toBeCloseTo(barTop(size.height), 2);
      expect(Math.max(a!.max.y, b!.max.y)).toBeGreaterThan(size.height);
      const across = size.long ? 'z' : 'x';
      expect(a!.max[across] - a!.min[across]).toBeGreaterThan(size.thick);
    },
  );

  it('carry one straight line of light from post to cap, over their tops and not under them', () => {
    for (const size of sizes) {
      const boxes = shut(size);
      const along = size.long ? 'x' : 'z';
      ([-1, 1] as const).forEach((side, i) => {
        const [top, ...rest] = barLines(size, side);
        // A door that runs along x shows its front to the camera, and has a second line there.
        expect(rest).toHaveLength(size.long ? 1 : 0);
        const [n, across] = size.long ? [0, 2] : [2, 0];
        const ends = [top!.at[n]! - top!.size[n]! / 2, top!.at[n]! + top!.size[n]! / 2];
        expect(Math.max(...ends.map(Math.abs))).toBeCloseTo(openingOf(size) / 2, 5);
        // It covers nearly all of its half of the opening.
        expect(top!.size[n]).toBeGreaterThan((openingOf(size) / 2) * 0.7);
        expect(top!.at[across]).toBe(0);
        const box = boxes[i]!;
        expect(ends[0]).toBeGreaterThanOrEqual(box.min[along]);
        expect(ends[1]).toBeLessThanOrEqual(box.max[along]);
        expect(top!.at[1]! + top!.size[1]! / 2).toBeGreaterThan(size.height);
      });
    }
  });

  it('are the same shape on every wall, turned', () => {
    const [long, across] = sizes.map(shut);
    expect(long![0]!.max.x - long![0]!.min.x).toBeCloseTo(across![0]!.max.z - across![0]!.min.z, 3);
    expect(long![0]!.max.z - long![0]!.min.z).toBeCloseTo(across![0]!.max.x - across![0]!.min.x, 3);
  });
});

describe('the doors drawn for a room', () => {
  const options = { tuning: defaultTuning(), content: loadBuiltInContent() };
  const space = spaceOf(stage);

  it('stand open in a room without a fight, and shut in one that is locked and has been for a while', () => {
    const { world, run } = makeRun(1);
    const open = new DoorActors(world, space, false);
    expect(open.report().every(({ shut, across }) => shut === 0 && across === 0)).toBe(true);
    open.dispose();
    goTo(world, roomOf(run, 'fight')!);
    wait(world, 24);
    const taken = resumeRun(options, takeSnapshot(world)!);
    const shutDoors = new DoorActors(taken, space, false);
    expect(shutDoors.report().length).toBeGreaterThan(0);
    expect(
      shutDoors.report().every(({ shut, across }) => shut > 0.95 && Math.abs(across - 1) < 0.05),
    ).toBe(true);
    shutDoors.dispose();
    win(world);
    const won = new DoorActors(world, space, false);
    expect(won.report().every(({ shut, across }) => shut === 0 && across === 0)).toBe(true);
    won.dispose();
  });

  /** Draws the doors a step at a time, as the game does, and says what they showed. */
  function film(world: World, doors: DoorActors, steps: number, each: () => void) {
    const thrown: unknown[] = [];
    const lights: number[] = [];
    const marks = {
      light: (...[, , , , share]: number[]) => lights.push(share!),
      throw: (...what: unknown[]) => thrown.push(what),
    };
    const shown = Array.from({ length: steps }, () => {
      each();
      const moment = { world, tuning: options.tuning, space, marks, alpha: 1, time: 0, dt: 1 / 60 };
      doors.draw(moment as unknown as Moment);
      return doors.report();
    });
    return { shown, thrown, lights };
  }

  it('slam as one event: each light comes on once, as its bars meet, and stays on', () => {
    const { world, run } = makeRun(1);
    goTo(world, roomOf(run, 'fight')!);
    run.sinceEntry = 0;
    const doors = new DoorActors(world, space, false);
    const { shown, thrown } = film(world, doors, 60, () => wait(world, 1));
    const sides = shown[0]!.length;
    for (let i = 0; i < sides; i++) {
      const lit = shown.map((at) => at[i]!.lit);
      expect(lit[0]).toBe(false);
      const changes = lit.filter((on, n) => n > 0 && on !== lit[n - 1]);
      expect(changes).toEqual([true]);
      // From then on the slab is up, though the bars spring back.
      const on = shown.slice(lit.indexOf(true)).map((at) => at[i]!);
      expect(on.every(({ shut }) => shut === 1)).toBe(true);
    }
    // Dust and sparks, once for each door.
    expect(thrown).toHaveLength(sides * 2);
    doors.dispose();
  });

  it('put their light out as the fight is won, and are then open for good', () => {
    const { world, run } = makeRun(1);
    goTo(world, roomOf(run, 'fight')!);
    const doors = new DoorActors(world, space, false);
    film(world, doors, 60, () => wait(world, 1));
    win(world);
    const { shown, lights } = film(world, doors, 90, () => wait(world, 1));
    expect(shown.flat().some(({ lit }) => lit)).toBe(false);
    expect(lights).toEqual([]);
    expect(shown.at(-1)!.every(({ shut, across }) => shut === 0 && across === 0)).toBe(true);
    doors.dispose();
  });

  it('are lit in a run taken up long after they slammed, with no slam to see', () => {
    const { world, run } = makeRun(1);
    goTo(world, roomOf(run, 'fight')!);
    wait(world, 400);
    const doors = new DoorActors(world, space, false);
    const { shown, thrown } = film(world, doors, 3, () => wait(world, 1));
    expect(shown.flat().every(({ lit }) => lit)).toBe(true);
    expect(thrown).toEqual([]);
    doors.dispose();
  });

  it('are found open by a room just come into, so that they can slam', () => {
    const { world, run } = makeRun(1);
    goTo(world, roomOf(run, 'fight')!);
    // Back to the instant of coming in.
    run.sinceEntry = 0;
    const doors = new DoorActors(world, space, false);
    expect(doors.report().every(({ across }) => across === 0)).toBe(true);
    doors.dispose();
  });
});
