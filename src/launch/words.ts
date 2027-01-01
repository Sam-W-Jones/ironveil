import { el } from '../bay/bayDom';
import { SKIP_HINT } from '../input/skipping';
import { plateCss, SCREEN_INK, wordPx, type WordsLook } from '../ui/wordsRule';
import type { LaunchLine } from './schema';
import './launch.css';

/** How each speaker is named beside a line. */
const NAMES = { control: 'Control', pilot: 'Pilot' } as const;

/**
 * The words of a launch: one line at a time, on a plate of its own low in the
 * picture, with the speaker's name above it. How large, how dark and where
 * come from the tuning (words.*), read at each line, so that the Text setting
 * acts at once. The picture of them is hidden from a screen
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

  /** `remind` says that a press skips it, and `look` is the live tuning of the words. */
  constructor(
    parent: HTMLElement,
    remind: boolean,
    private readonly look: WordsLook,
  ) {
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
    this.style();
  }

  /** Sets the sizes, colours and place the sheet reads. */
  private style(): void {
    const { look } = this;
    const { style } = this.root;
    style.setProperty('--ws', String(look.scale));
    style.setProperty('--least', `${wordPx(look.launchMinPx, look, look.launchMinPx)}px`);
    style.setProperty('--ink', SCREEN_INK);
    style.setProperty('--name', look.nameColor);
    style.setProperty('--plate', plateCss(look));
    style.setProperty('--across', String(look.launchAcross));
  }

  /**
   * Fades the line in and out, softly, as `age` ms into the `length` it is
   * up. The clock is the launch's, so that it keeps step with the rest.
   */
  level(age: number, length: number): void {
    const { fadeInMs, fadeOutMs } = this.look;
    const share = Math.min(
      fadeInMs > 0 ? age / fadeInMs : 1,
      fadeOutMs > 0 ? (length - age) / fadeOutMs : 1,
      1,
    );
    const text = Math.max(0, share).toFixed(3);
    if (this.shown.style.getPropertyValue('--level') !== text) {
      this.shown.style.setProperty('--level', text);
    }
  }

  /** Shows line `at` of the set, or none for -1. It changes nothing when it is shown already. */
  show(lines: readonly LaunchLine[], at: number): void {
    if (at === this.at) return;
    this.at = at;
    this.style();
    const line = lines[at];
    this.shown.hidden = !line;
    if (!line) return;
    this.who.textContent = line.who === null ? '' : NAMES[line.who];
    this.who.hidden = line.who === null;
    this.text.textContent = line.text;
    this.fit();
    // A line each time: the reader says what is new, and not what was said before.
    this.live.textContent = line.who === null ? line.text : `${NAMES[line.who]}: ${line.text}`;
  }

  /** Draws the plate in to the longest row of a line that wraps: a browser leaves it as wide as if the line had filled it. */
  private fit(): void {
    const { text } = this;
    text.style.maxWidth = '';
    const range = document.createRange();
    range.selectNodeContents(text);
    const rows = [...range.getClientRects()];
    if (rows.length < 2) return;
    const size = Number.parseFloat(getComputedStyle(text).fontSize);
    // In letters' sizes, so that it holds when the window changes.
    const wide = Math.max(...rows.map(({ width }) => width)) / size;
    text.style.maxWidth = `${(wide + 0.05).toFixed(2)}em`;
  }

  /** The last of them has been read: the reminder goes, and the rest is the picture's. */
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
