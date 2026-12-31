import { tuning } from '../src/config/tuning';
import { scoreOf, timed, type Choke, type Mix, type Note } from '../src/launch/score';
import { hear, hearNotes } from './launchHear';
import { planOf } from './launchPlan';

/**
 * The sound of a launch without its picture, so that it can be rendered over and over while it
 * is being written. Its address takes what dev/launch.html's does: see launchPlan.ts. `play`
 * renders any notes by themselves, to measure one voice.
 */
const { plan, cues, slots } = planOf(new URLSearchParams(location.search));
const dark = plan.quirk === 'ring-out' ? plan.look.ring : -1;
Object.assign(window, {
  launch: {
    ...{ cues, plan, tuning },
    hear: (only: Parameters<typeof hear>[0], sides?: 1 | 2) =>
      hear(only, { plan, cues, slots, tuning }, sides),
    /** The piece as it is written, with every length known. */
    score: () => scoreOf(tuning.launchMusic.take, cues, tuning, dark),
    play: (notes: readonly Note[], ms: number, mix: Mix = {}, chokes: readonly Choke[] = []) => {
      const all = notes.map((note) => timed(note, tuning.launchVoices));
      return hearNotes(all, { chokes, mix }, ms, tuning);
    },
  },
});
document.body.dataset.ready = '1';
