import { describe, expect, it } from 'vitest';
import { firstLanding, scenesOf } from '../../src/data/sceneContent';
import { visit } from '../../src/sim/run';
import { NO_INPUT } from '../../src/sim/player';
import { createWorld, step } from '../../src/sim/world';
import { book, content, FRAME, game, newRun, tuning } from './cutsceneGame';

const FIRST = firstLanding(book)!.id;
const drawn = scenesOf(book, 'landing').flatMap(({ id, first }) => (first ? [] : [id]));

describe('when a landing plays', () => {
  it('is as a run begins, holding the world until it is over', () => {
    const { cutscenes, log, frames } = game();
    const world = newRun();
    frames(world, 1);
    expect(log).toMatchObject({ held: true, listening: true, shown: true });
    expect(cutscenes.report().playing).toBe(FIRST);
    frames(world, 80);
    expect(log).toMatchObject({ held: false, listening: false, shown: false, ended: [false] });
    expect(cutscenes.report()).toMatchObject({ playing: null, played: 1, skipped: 0 });
    frames(world, 200);
    expect(log.begun).toHaveLength(1);
  });

  it('is in every sector, and in no other room', () => {
    const { log, frames } = game();
    const world = newRun();
    frames(world, 100);
    visit(world, 0, 'fight');
    frames(world, 100);
    visit(world, 0, 'boss');
    frames(world, 100);
    expect(log.begun).toHaveLength(1);
    for (const sector of [1, 2]) {
      visit(world, sector, 'start');
      frames(world, 100);
      expect(log.begun).toHaveLength(sector + 1);
    }
    expect(new Set(log.begun.map(({ scene }) => scene.id)).size).toBe(3);
    expect(log.seen).toEqual(log.begun.map(({ scene }) => scene.id));
  });

  it('is not when you walk back into the room you landed in', () => {
    const { cutscenes, log, frames } = game();
    const world = newRun();
    frames(world, 100);
    visit(world, 0, 'fight');
    frames(world, 5);
    visit(world, 0, 'start');
    frames(world, 5);
    expect(log.begun).toHaveLength(1);
    // Nor in one that was taken up in the room beside it.
    visit(world, 1, 'fight');
    cutscenes.resume(world);
    visit(world, 1, 'start');
    frames(world, 5);
    expect(log.begun).toHaveLength(1);
    // Another run has a landing of its own in the same room.
    frames(newRun(), 1);
    expect(log.begun).toHaveLength(2);
  });

  it('is not when a run is taken up again, but is in the sector after it', () => {
    const { cutscenes, log, frames } = game();
    const world = newRun();
    cutscenes.resume(world);
    frames(world, 100);
    expect(log.begun).toEqual([]);
    visit(world, 1, 'start');
    frames(world, 1);
    expect(log.begun).toHaveLength(1);
  });

  it('is not in the sandbox, nor before there is a world', () => {
    const { log, frames } = game();
    frames(undefined, 5);
    frames(createWorld({ seed: 1, tuning, content, mode: 'sandbox' }), 5);
    expect(log.begun).toEqual([]);
  });

  it('waits under a menu, and is of the world the menu leaves', () => {
    const { log, frames } = game();
    log.busy = true;
    frames(newRun(), 50);
    expect(log.begun).toEqual([]);
    const chosen = newRun(2);
    frames(chosen, 1);
    log.busy = false;
    frames(chosen, 1);
    expect(log.begun).toHaveLength(1);
  });

  it('waits under the launch, whose own press is not taken for one of the landing', () => {
    const { cutscenes, log, frames } = game();
    const world = newRun();
    log.busy = true;
    frames(world, 5);
    cutscenes.skip();
    log.busy = false;
    frames(world, 5);
    expect(log).toMatchObject({ held: true, ended: [] });
  });

  it('is never with them off, and none is owed when they are put on', () => {
    const { log, frames } = game();
    const world = newRun();
    log.wanted = false;
    frames(world, 5);
    log.wanted = true;
    frames(world, 5);
    expect(log.begun).toEqual([]);
    expect(log.seen).toEqual([]);
    visit(world, 1, 'start');
    frames(world, 1);
    expect(log.begun).toHaveLength(1);
  });

  it('is always the same one as a run begins, whichever sector that is, and in no other', () => {
    const { log, frames } = game();
    for (let i = 0; i < 6; i++) {
      const world = newRun(i);
      if (i % 3 > 0) visit(world, i % 3, 'start');
      frames(world, 100);
      expect(log.begun.at(-1)!.scene.id).toBe(FIRST);
      visit(world, (i + 1) % 3, 'start');
      frames(world, 100);
      expect(drawn).toContain(log.begun.at(-1)!.scene.id);
    }
    // It goes another way each time.
    expect(new Set(log.begun.map(({ seed }) => seed)).size).toBe(12);
  });

  it('is not one too much like that in the sector after it', () => {
    const { log, frames } = game();
    for (let i = 0; i < 60; i++) {
      const world = newRun(i);
      for (const sector of [0, 1, 2]) {
        visit(world, sector, 'start');
        frames(world, 100);
      }
    }
    const nth = (n: number): string[] =>
      log.begun.flatMap(({ scene }, i) => (i % 3 === n ? [scene.id] : []));
    expect(nth(1)).not.toContain('hard-drop');
    expect(nth(2)).toContain('hard-drop');
  });

  it('goes straight on from a launch that was watched to its end, and from nothing else', () => {
    const asked: string[] = [];
    let watched = false;
    const { log, frames } = game({
      launched: () => {
        asked.push('');
        return watched;
      },
    });
    const world = newRun();
    // The room is there under the launch already, which is not over yet.
    log.busy = true;
    frames(world, 5);
    expect(asked).toEqual([]);
    [log.busy, watched] = [false, true];
    frames(world, 100);
    visit(world, 1, 'start');
    frames(world, 100);
    watched = false;
    frames(newRun(2), 100);
    expect(log.begun.map(({ joins }) => joins)).toEqual([true, false, false]);
    expect(asked).toHaveLength(2);
  });

  it('is gone through unseen once while the launch has the picture, as it will then be seen', () => {
    const { cutscenes, log, frames } = game({ launched: () => true });
    const world = newRun();
    log.launching = true;
    frames(world, 5);
    expect(log.readied).toHaveLength(1);
    expect(cutscenes.isDue).toBe(true);
    log.launching = false;
    frames(world, 100);
    const { scene, seed, joins } = log.begun[0]!;
    expect(log.readied[0]).toMatchObject({ scene, seed, joins });
    // Whatever that does is not heard, and strikes nothing.
    expect(log.readied[0]!.heard ?? log.readied[0]!.struck).toBeUndefined();
    expect(cutscenes.isDue).toBe(false);
    // Any other landing waits for its own moment, and so does a first one that waits for a menu.
    log.launching = true;
    visit(world, 1, 'start');
    frames(world, 5);
    [log.launching, log.busy] = [false, true];
    frames(newRun(2), 5);
    expect(log.readied).toHaveLength(1);
  });

  it('tells of its end, and whether a press brought it', () => {
    const ends: boolean[] = [];
    const { cutscenes, frames } = game({ ended: (skipped) => ends.push(skipped) });
    frames(newRun(), 100);
    expect(ends).toEqual([false]);
    const world = newRun(2);
    frames(world, 5);
    cutscenes.skip();
    frames(world, 1);
    expect(ends).toEqual([false, true]);
  });

  it('tells of its own blow', () => {
    const blows: number[] = [];
    const { log, frames } = game({ struck: (strength) => blows.push(strength) });
    frames(newRun(), 1);
    log.begun[0]!.struck!(0.5);
    expect(blows).toEqual([0.5]);
  });

  it('is not the one before, whatever run it is, and can be another the next time', () => {
    const { log, frames } = game();
    for (let i = 0; i < 40; i++) {
      const world = newRun(7);
      frames(world, 100);
      for (const sector of [1, 2]) {
        visit(world, sector, 'start');
        frames(world, 100);
      }
    }
    const ids = log.begun.flatMap(({ scene }) => (scene.first ? [] : [scene.id]));
    ids.forEach((id, i) => expect(id).not.toBe(ids[i - 1]));
    expect(new Set(ids).size).toBe(drawn.length);
    // Even the same landing does not go the same way.
    expect(new Set(log.begun.map(({ seed }) => seed)).size).toBeGreaterThan(20);
  });

  it('is the one asked for in the address, every time', () => {
    const { log, frames } = game({ always: 'burn' });
    for (let i = 0; i < 3; i++) frames(newRun(i), 100);
    expect(log.begun.map(({ scene }) => scene.id)).toEqual(['burn', 'burn', 'burn']);
  });
});

describe('how a cutscene ends', () => {
  it('is at once on a press, or on a button of a controller', () => {
    const { cutscenes, log, frames } = game();
    const world = newRun();
    frames(world, 5);
    cutscenes.skip();
    frames(world, 1);
    expect(log).toMatchObject({ held: false, listening: false, shown: false, ended: [true] });
    visit(world, 1, 'start');
    frames(world, 5);
    expect(log.held).toBe(true);
    frames(world, 1, { ...FRAME, padPressed: true });
    expect(log).toMatchObject({ held: false, ended: [true, true] });
    expect(cutscenes.report()).toMatchObject({ played: 2, skipped: 2 });
  });

  it('is not hurried by a slow frame, which would leap over the landing', () => {
    const { cutscenes, frames } = game();
    const world = newRun();
    frames(world, 2, { ...FRAME, ms: 5000 });
    expect(cutscenes.report().share).toBeCloseTo(tuning.scenes.longestMs / 1000);
  });

  it('is at once when the room is left in the middle of it, as by the debug panel', () => {
    const { log, frames } = game();
    const world = newRun();
    frames(world, 3);
    visit(world, 0, 'fight');
    frames(world, 1);
    expect(log).toMatchObject({ held: false, ended: [true] });
  });

  it('lets the world step again from just where it was', () => {
    const { frames, log } = game();
    const [world, other] = [newRun(3), newRun(3)];
    frames(world, 100);
    expect(log.ended).toEqual([false]);
    for (const each of [world, other]) for (let i = 0; i < 30; i++) step(each, NO_INPUT);
    expect(world.player).toEqual(other.player);
  });
});

describe('the line about skipping', () => {
  it('is shown with the first of all only', () => {
    const { log, frames } = game();
    frames(newRun(), 100);
    expect(new Set(log.hints)).toEqual(new Set([true]));
    log.hints.length = 0;
    frames(newRun(), 100);
    expect(new Set(log.hints)).toEqual(new Set([false]));
  });
});
