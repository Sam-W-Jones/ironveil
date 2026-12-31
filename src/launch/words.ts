import { el } from '../bay/bayDom';
import { SKIP_HINT } from '../input/skipping';
import type { LaunchLine } from './schema';
import './launch.css';

/** How each speaker is named beside a line. */
const NAMES = { control: 'Control', pilot: 'Pilot' } as const;

/**
 * The words of a launch: one line at a time, low on the left, with the
 * speaker's name small above it. The picture of them is hidden from a screen
 * reader and a live region gives it each line once, so none is read twice.
 */
export class Words {
  readonly root: HTMLElement;
  private readonly shown: HTMLElement;
  private readonly who: HTMLElement;
  private readonly text: HTMLElement;
  private readonly live: HTMLElement;
  private readonly dim: HTMLElement;
  private at = -1;

  /** `remind` says that a press skips it. */
  constructor(parent: HTMLElement, remind: boolean) {
    this.root = el(
      'section',
      'launch',
      { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Launch' },
      parent,
    );
    this.dim = el('div', 'launch-dim', {}, this.root);
    this.shown = el('div', 'launch-words', { 'aria-hidden': 'true' }, this.root);
    this.who = el('p', 'launch-who', {}, this.shown);
    this.text = el('p', 'launch-text', {}, this.shown);
    if (remind) {
      el('p', 'launch-skip', { 'aria-hidden': 'true' }, this.root).textContent = SKIP_HINT;
    }
    this.live = el('p', 'launch-live', { role: 'status', 'aria-live': 'polite' }, this.root);
    this.shown.hidden = true;
  }

  /** Shows line `at` of the set, or none for -1. It changes nothing when it is shown already. */
  show(lines: readonly LaunchLine[], at: number): void {
    if (at === this.at) return;
    this.at = at;
    const line = lines[at];
    this.shown.hidden = !line;
    if (!line) return;
    this.who.textContent = line.who === null ? '' : NAMES[line.who];
    this.who.hidden = line.who === null;
    this.text.textContent = line.text;
    // A line each time: the reader says what is new, and not what was said before.
    this.live.textContent = line.who === null ? line.text : `${NAMES[line.who]}: ${line.text}`;
  }

  /** The last of them has been read: the shade under them goes, and the rest is the picture's. */
  over(): void {
    this.root.classList.add('launch-over');
  }

  /** Darkens the picture, from 0 to 1, as it begins and as the run takes over. */
  fade(share: number): void {
    const text = share <= 0 ? '' : share.toFixed(3);
    if (this.dim.style.opacity !== text) this.dim.style.opacity = text;
  }

  dispose(): void {
    this.root.remove();
  }
}
