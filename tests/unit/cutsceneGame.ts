import { defaultTuning } from '../../src/config/tuning';
import { loadBuiltInContent } from '../../src/data/content';
import { loadBuiltInScenes } from '../../src/data/sceneContent';
import { Cutscenes, type CutsceneGame } from '../../src/game/cutscenes';
import { createWorld, type World } from '../../src/sim/world';
import type { SceneWish } from '../../src/stage/scenes/begin';
import type { SceneRun } from '../../src/stage/scenes/sceneRun';

export const content = loadBuiltInContent();
export const book = loadBuiltInScenes();
export const tuning = defaultTuning();
export const FRAME = { ms: 16, alpha: 1, padPressed: false };

export const newRun = (seed = 1): World => createWorld({ seed, tuning, content, mode: 'run' });

/** The cutscenes over a stage that only counts, whose scenes take one second. */
export function game(change: Partial<CutsceneGame> = {}) {
  const log = {
    begun: [] as SceneWish[],
    ended: [] as boolean[],
    readied: [] as SceneWish[],
    held: false,
    listening: false,
    hints: [] as boolean[],
    shown: false,
    seen: [] as string[],
    met: [] as string[],
    busy: false,
    launching: false,
    wanted: true,
  };
  const cutscenes = new Cutscenes({
    ...{ book, tuning, always: null, heard: () => undefined, launched: () => false },
    wanted: () => log.wanted,
    still: () => false,
    held: () => log.busy || log.launching || log.held,
    launching: () => log.launching,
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
          // A name once a press may end it.
          get caption() {
            return time > 0.6 ? { text: 'NAME', under: '' } : null;
          },
        };
        return run as unknown as SceneRun;
      },
      endScene: (_run, skipped) => log.ended.push(skipped),
      rehearse: (wish) => log.readied.push(wish),
    }),
    landings: () => log.seen,
    keepLandings: (ids) => (log.seen = ids),
    entrances: () => log.met,
    keepEntrances: (ids) => (log.met = ids),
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
