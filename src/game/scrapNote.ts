import type { Tuning } from '../config/tuning';
import type { Run } from '../sim/runState';
import type { World } from '../sim/world';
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

  update({ run, refit }: World, ms: number, { scrap, runHud }: Tuning): ScrapLine | null {
    if (!run) return null;
    if (run !== this.run) {
      this.run = run;
      this.last = run.scrap;
      this.left = 0;
    }
    if (run.scrap !== this.last) this.left = scrap.showMs;
    else if (!refit) this.left -= ms;
    this.last = run.scrap;
    if (refit || this.left <= 0) return null;
    const { fadeInMs, fadeOutMs } = runHud;
    const alpha = fade(scrap.showMs - this.left, this.left, fadeInMs, fadeOutMs);
    return { text: `SCRAP ${run.scrap}`, alpha };
  }
}
