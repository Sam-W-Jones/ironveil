import { describe, expect, it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import { loadBuiltInContent } from '../../src/data/content';
import type { RoomKind } from '../../src/data/schemas';
import { Hints } from '../../src/game/hints';
import { DEFAULT_BINDINGS } from '../../src/input/bindings';
import { inputNames } from '../../src/input/names';
import { doorZones, isLocked, slamAge, slamStep } from '../../src/sim/doors';
import { OUTWARD, type Side } from '../../src/sim/map';
import { visit } from '../../src/sim/run';
import { resumeRun, takeSnapshot } from '../../src/sim/snapshot';
import { darkness } from '../../src/sim/runState';
import { stepsIn } from '../../src/sim/time';
import {
  goTo,
  leaveBy,
  makeRun,
  press,
  roomOf,
  routeTo,
  standInDoor,
  wait,
  waive,
  win,
} from './runWorlds';

/** The way a mech pushes at a wall: straight out through it. */
const push = (side: Side) => ({ moveX: OUTWARD[side].x, moveY: OUTWARD[side].y });

/** A run standing in the first fight room, just after coming in. */
function atFight(seed = 1) {
  const { world, run } = makeRun(seed);
  goTo(world, roomOf(run, 'fight')!);
  return { world, run, side: run.cameBy! };
}

describe('a room whose fight is still to be won', () => {
  it('is locked from the step you come in, and holds a mech that walks straight back', () => {
    const { world, run, side } = atFight();
    const there = run.roomId;
    expect(run.phase).toBe('arriving');
    expect(isLocked(run)).toBe(true);
    expect(doorZones(world).every(({ locked }) => locked)).toBe(true);
    const opened = world.tally.doorsOpened;
    for (let i = 0; i < 40; i++) press(world, push(side));
    expect(run).toMatchObject({ roomId: there, transition: null });
    expect(world.tally.doorsOpened).toBe(opened);
  });

  it('holds a mech that dashes straight back, and one set down in the door itself', () => {
    const { world, run, side } = atFight();
    const there = run.roomId;
    press(world, { ...push(side), dash: true });
    for (let i = 0; i < 40; i++) press(world, push(side));
    expect(run.roomId).toBe(there);
    standInDoor(world, side);
    wait(world, 5);
    expect(run).toMatchObject({ roomId: there, transition: null });
  });

  it('stays locked when the fight begins, though that comes only after its delay', () => {
    const { world, run } = atFight();
    wait(world, stepsIn(world.tuning.run.fightDelayMs) - 2);
    expect(run.phase).toBe('arriving');
    expect(isLocked(run)).toBe(true);
    wait(world, 4);
    expect(run.phase).toBe('fighting');
    expect(isLocked(run)).toBe(true);
    win(world);
    expect(isLocked(run)).toBe(false);
  });

  for (const kind of ['fight', 'elite', 'boss'] as const satisfies RoomKind[]) {
    it(`covers a ${kind} room, which is open again once won and when come back to`, () => {
      const { world, run } = makeRun(3);
      expect(visit(world, 0, kind)).toBe(true);
      expect(run.phase).toBe('arriving');
      expect(isLocked(run)).toBe(true);
      expect(doorZones(world).every(({ locked }) => locked)).toBe(true);
      win(world);
      expect(isLocked(run)).toBe(false);
      const here = run.roomId;
      visit(world, 0, 'start');
      expect(isLocked(run)).toBe(false);
      visit(world, 0, kind);
      expect(run.roomId).toBe(here);
      expect(run.phase).toBe('cleared');
      expect(isLocked(run)).toBe(false);
      expect(doorZones(world).every(({ locked }) => !locked)).toBe(true);
    });
  }

  it('is never a start or a salvage bay', () => {
    const { world, run } = makeRun(2);
    for (const kind of ['start', 'bay'] as const) {
      visit(world, 0, kind);
      expect(run.phase).toBe('quiet');
      expect(isLocked(run)).toBe(false);
      expect(doorZones(world).every(({ locked }) => !locked)).toBe(true);
    }
  });

  it('is found locked by a run taken up there, and the doors still hold', () => {
    const { world, run } = atFight(4);
    wait(world, 5);
    const options = { tuning: defaultTuning(), content: loadBuiltInContent() };
    const again = resumeRun(options, takeSnapshot(world)!);
    const there = again.run!.roomId;
    expect(again.run!.phase).toBe('arriving');
    expect(isLocked(again.run!)).toBe(true);
    expect(again.run!.sinceEntry).toBe(run.sinceEntry);
    standInDoor(again, doorZones(again)[0]!.side);
    wait(again, 5);
    expect(again.run).toMatchObject({ roomId: there, transition: null });
  });

  it('is found open by a run taken up there after it was won', () => {
    const { world } = atFight(4);
    win(world);
    wait(world, 120);
    const options = { tuning: defaultTuning(), content: loadBuiltInContent() };
    const again = resumeRun(options, takeSnapshot(world)!);
    expect(isLocked(again.run!)).toBe(false);
    leaveBy(again, doorZones(again)[0]!.side);
    expect(again.run!.roomId).not.toBe(world.run!.roomId);
  });
});

describe('the slam', () => {
  it('is counted once on coming into a room with a fight, and not in one without', () => {
    const { world, run } = makeRun(1);
    expect(world.tally.doorSlams).toBe(0);
    // It comes as the room lights up, so it is counted by the time you can move.
    goTo(world, roomOf(run, 'fight')!);
    expect(world.tally.doorSlams).toBe(1);
    wait(world, 120);
    expect(world.tally.doorSlams).toBe(1);
    win(world);
    wait(world, 60);
    expect(world.tally.doorSlams).toBe(1);
    // A room already won, and a bay, have none to slam.
    visit(world, 0, 'start');
    visit(world, 0, 'fight');
    visit(world, 0, 'bay');
    wait(world, 120);
    expect(world.tally.doorSlams).toBe(1);
  });

  it('comes as the room lights up: the sound when its first bars meet', () => {
    const { world, run } = makeRun(1);
    const route = routeTo(run, roomOf(run, 'fight')!);
    for (const side of route.slice(0, -1)) {
      if (isLocked(run)) waive(world);
      leaveBy(world, side);
    }
    standInDoor(world, route.at(-1)!);
    press(world);
    const { run: settings } = world.tuning;
    while (world.tally.doorSlams === 0) press(world);
    expect(run.transition?.swapped).toBe(true);
    expect(run.sinceEntry).toBe(slamStep(settings) + 1);
    expect(slamAge(run, settings)).toBe(1);
    // The dark has gone out and the room is lighting up, not yet lit.
    expect(darkness(run, settings)).toBeGreaterThan(0);
  });

  it('is over, sound and all, before a boss scene can begin', () => {
    const { run, lockSound } = defaultTuning();
    const heard = slamStep(run) + stepsIn(lockSound.ms);
    // The room's own time runs through its lighting up, and the fight, with the scene, comes the delay after that.
    expect(heard).toBeLessThan(stepsIn(run.darkInMs) + stepsIn(run.fightDelayMs));
  });

  it('plays once in a boss room, whether or not the fight has begun', () => {
    const { world, run } = makeRun(2);
    visit(world, 0, 'boss');
    expect(run.phase).toBe('arriving');
    wait(world, 400);
    expect(run.phase).toBe('fighting');
    expect(world.tally.doorSlams).toBe(1);
  });
});

describe('a push at a locked door', () => {
  function pushing(steps: number) {
    const { world, run, side } = atFight();
    standInDoor(world, side);
    const at: number[] = [];
    for (let i = 0; i < steps; i++) {
      const before = world.tally.doorKnocks;
      press(world, push(side));
      if (world.tally.doorKnocks > before) at.push(i);
    }
    return { world, run, side, at };
  }

  it('knocks at once, and then no more than twice a second', () => {
    const { world, run, side, at } = pushing(180);
    expect(at[0]).toBe(0);
    expect(run.knockSide).toBe(side);
    const gap = stepsIn(world.tuning.run.knockGapMs);
    for (let i = 1; i < at.length; i++) expect(at[i]! - at[i - 1]!).toBeGreaterThanOrEqual(gap);
    // Three seconds of pushing: six knocks, and one more for the one at once.
    expect(at.length).toBeGreaterThanOrEqual(5);
    expect(at.length).toBeLessThanOrEqual(7);
    expect(world.tally.doorKnocks).toBe(at.length);
  });

  it('is not a knock to stand there, or to push along the wall', () => {
    const { world, run, side } = atFight();
    standInDoor(world, side);
    wait(world, 30);
    for (let i = 0; i < 30; i++) press(world, { moveX: OUTWARD[side].y, moveY: OUTWARD[side].x });
    expect(world.tally.doorKnocks).toBe(0);
    expect(run.knockSide).toBeNull();
  });

  it('is nothing at a door that is open', () => {
    const { world, run } = makeRun(1);
    const side = doorZones(world)[0]!.side;
    standInDoor(world, side);
    press(world, push(side));
    expect(world.tally.doorKnocks).toBe(0);
    expect(run.transition).not.toBeNull();
  });

  it('is forgotten in the next room', () => {
    const { world, run } = pushing(10);
    expect(run.knockSide).not.toBeNull();
    win(world);
    leaveBy(world, doorZones(world)[0]!.side);
    expect(run.knockSide).toBeNull();
  });
});

describe('the hint of the locked doors', () => {
  const names = inputNames('keys', DEFAULT_BINDINGS);
  const { hints: look } = defaultTuning();
  const MS = 1000 / 60;
  const done = ['move', 'fire', 'dash', 'refit', 'ability', 'offline', 'lift', 'signs', 'graze'];
  const LINE = 'The doors stay locked until the room is clear';

  /** A run in a fight room, whose first push at the door has been made. */
  function pushed() {
    const { world, run, side } = atFight();
    world.enemies.length = 0;
    standInDoor(world, side);
    press(world, push(side));
    return { world, run };
  }

  it('comes with the first push at a locked door, is told once, and takes the general hint with it', () => {
    const kept: string[][] = [];
    const hints = new Hints(done, (all) => kept.push(all), defaultTuning().words);
    const { world } = pushed();
    expect(hints.next(world, names, look, MS)).toBe(LINE);
    // No time passes for a hint while the world stands still.
    press(world);
    expect(hints.next(world, names, look, look.tellMs)).toBe('');
    expect(kept.at(-1)).toEqual(expect.arrayContaining(['locked', 'aim']));
    wait(world, 40);
    press(world, push(world.run!.cameBy!));
    expect(hints.next(world, names, look, MS)).toBe('');
  });

  it('does not come before a push, whatever else is true', () => {
    const hints = new Hints(done, () => undefined, defaultTuning().words);
    const { world, run } = atFight();
    world.enemies.length = 0;
    expect(isLocked(run)).toBe(true);
    expect(hints.next(world, names, look, MS)).not.toBe(LINE);
  });

  it('does not come after the general hint, once a room has been cleared', () => {
    const hints = new Hints([...done, 'aim'], () => undefined, defaultTuning().words);
    const { world } = pushed();
    expect(hints.next(world, names, look, MS)).toBe('');
  });

  it('goes when the room is won', () => {
    const hints = new Hints(done, () => undefined, defaultTuning().words);
    const { world } = pushed();
    expect(hints.next(world, names, look, MS)).toBe(LINE);
    win(world);
    expect(hints.next(world, names, look, MS)).not.toBe(LINE);
  });
});
