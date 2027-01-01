import type { Tuning } from '../config/tuning';
import type { Run } from '../sim/runState';
import type { World } from '../sim/world';
import { wordMs } from '../ui/wordsRule';
import { fade } from './hudNotes';

/** Your scrap, to show under the map. */
export interface ScrapLine {
  readonly text: string;
  readonly alpha: number;
}

/** Notices your scrap changing, and says how much there is for a while. The bay always shows it, so it waits behind that. */
export class ScrapNote {
  private run: Run | null = null;
  private last = 0;
  private left = 0;
  private age = 0;

  update({ run, refit }: World, ms: number, { scrap, words }: Tuning): ScrapLine | null {
    if (!run) return null;
    if (run !== this.run) {
      this.run = run;
      this.last = run.scrap;
      this.left = 0;
    }
    const text = `SCRAP ${run.scrap}`;
    if (run.scrap !== this.last) {
      // One that is up already only counts on: it does not fade in again.
      if (this.left <= 0) this.age = 0;
      this.left = Math.max(scrap.showMs, wordMs(text, words));
    } else if (!refit) {
      this.left -= ms;
      this.age += ms;
    }
    this.last = run.scrap;
    if (refit || this.left <= 0) return null;
    return { text, alpha: fade(this.age, this.left, words.fadeInMs, words.fadeOutMs) };
  }
}
