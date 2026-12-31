import { describe, expect, it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import { loadBuiltInContent } from '../../src/data/content';
import { loadBuiltInScenes, scenesOf } from '../../src/data/sceneContent';
import { Cutscenes, type CutsceneGame } from '../../src/game/cutscenes';
import { visit } from '../../src/sim/run';
import { NO_INPUT } from '../../src/sim/player';
import { createWorld, step, type World } from '../../src/sim/world';
import type { SceneWish } from '../../src/stage/scenes/begin';
import type { SceneRun } from '../../src/stage/scenes/sceneRun';

const content = loadBuiltInContent();
const book = loadBuiltInScenes();
const tuning = defaultTuning();
const landings = scenesOf(book, 'landing').map(({ id }) => id);
const FRAME = { ms: 16, alpha: 1, padPressed: false };

const newRun = (seed = 1): World => createWorld({ seed, tuning, content, mode: 'run' });

/** The cutscenes over a stage that only counts, whose scenes take one second. */
function game(change: Partial<CutsceneGame> = {}) {
  const log = {
    begun: [] as SceneWish[],
    ended: [] as boolean[],
    held: false,
    listening: false,
    hints: [] as boolean[],
    shown: false,
    seen: [] as string[],
    busy: false,
    wanted: true,
  };
  const cutscenes = new Cutscenes({
    ...{ book, tuning, always: null, heard: () => undefined },
    wanted: () => log.wanted,
    still: () => false,
    held: () => log.busy || log.held,
    hold: (on) => (log.held = on),
    stage: () => ({
      beginScene: (_world, _alpha, wish) => {
        log.begun.push(wish);
        let time = 0;
        const run = {
          id: wish.scene.id,
          advance: (seconds: number) => (time += seconds),
          get share() {
            return Math.min(1, time);
          },
          get done() {
            return time >= 1;
          },
        };
        return run as unknown as SceneRun;
      },
      endScene: (_run, skipped) => log.ended.push(skipped),
    }),
    landings: () => log.seen,
    keepLandings: (ids) => (log.seen = ids),
    listen: (on) => (log.listening = on),
    frame: (run, hint) => {
      log.shown = run !== null;
      if (run) log.hints.push(hint);
    },
    ...change,
  });
  const frames = (world: World | undefined, count: number, beat = FRAME): void => {
    for (let i = 0; i < count; i++) cutscenes.update(world, beat);
  };
  return { cutscenes, log, frames };
}

describe('when a landing plays', () => {
  it('is as a run begins, holding the world until it is over', () => {
    const { cutscenes, log, frames } = game();
    const world = newRun();
    frames(world, 1);
    expect(log).toMatchObject({ held: true, listening: true, shown: true });
    expect(landings).toContain(cutscenes.report().playing);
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

  it('is not the one before, whatever run it is, and can be another the next time', () => {
    const { log, frames } = game();
    for (let i = 0; i < 40; i++) frames(newRun(7), 100);
    const ids = log.begun.map(({ scene }) => scene.id);
    ids.forEach((id, i) => expect(id).not.toBe(ids[i - 1]));
    expect(new Set(ids).size).toBe(landings.length);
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
