import type { InputNames } from '../input/names';
import type { RefitKeys } from '../input/refitKeys';
import { button, el, type Writer } from './bayDom';
import type { BayWorks } from './worksInfo';

/** How many upgrades a part has a choice of, at most: the bay has room for no more. */
const MOST_CHOICES = 2;

interface ChoiceEls {
  readonly root: HTMLButtonElement;
  readonly key: HTMLElement;
  readonly name: HTMLElement;
  readonly note: HTMLElement;
  readonly line: HTMLElement;
}

/**
 * The scrap you have and what it can do for the part shown, under the slots:
 * its upgrades, or the one it has, and the key that strips it. As with the
 * rest of the bay, a click asks the game for what the key would.
 */
export class WorksView {
  private readonly root: HTMLElement;
  private readonly scrap: HTMLElement;
  private readonly strip: HTMLButtonElement;
  private readonly stripKey: HTMLElement;
  private readonly stripWords: HTMLElement;
  private readonly choices: ChoiceEls[] = [];
  private readonly made: HTMLElement;
  private readonly madeName: HTMLElement;
  private readonly madeLine: HTMLElement;
  private readonly none: HTMLElement;
  private readonly said: HTMLElement;

  constructor(
    parent: Element,
    private readonly w: Writer,
    ask: (keys: Partial<RefitKeys>) => void,
    signal: AbortSignal,
  ) {
    this.root = el('section', 'bay-works', { 'aria-label': 'Scrap and upgrades' }, parent);
    const head = el('div', 'bay-scrap', {}, this.root);
    const held = el('p', '', {}, head);
    held.append('Scrap ');
    this.scrap = el('b', '', {}, held);
    this.strip = button('bay-strip', '', head);
    this.stripKey = el('i', '', { 'aria-hidden': 'true' }, this.strip);
    this.stripWords = el('span', '', {}, this.strip);
    this.strip.addEventListener('click', () => ask({ strip: true }), { signal });
    for (let at = 0; at < MOST_CHOICES; at++) {
      const root = button('bay-choice', '', this.root);
      const key = el('i', '', { 'aria-hidden': 'true' }, root);
      const name = el('b', '', {}, root);
      const note = el('em', '', {}, root);
      const line = el('span', '', {}, root);
      root.addEventListener('click', () => ask({ upgrade: at }), { signal });
      this.choices.push({ root, key, name, note, line });
    }
    this.made = el('p', 'bay-made', {}, this.root);
    this.madeName = el('b', '', {}, this.made);
    this.madeLine = el('span', '', {}, this.made);
    this.none = el('p', 'bay-none', {}, this.root);
    this.said = el('p', 'bay-said', { role: 'status' }, this.root);
  }

  /** Shows it, or nothing outside a run. */
  show(works: BayWorks | null, names: InputNames): void {
    this.root.hidden = !works;
    if (!works) return;
    this.w.text(this.scrap, String(works.scrap));
    this.strip.hidden = !works.strip;
    this.w.text(this.stripKey, names.strip);
    this.w.text(this.stripWords, works.strip?.text ?? '');
    this.w.flag(this.strip, 'asked', works.strip?.asked === true);
    this.choices.forEach((els, at) => {
      const choice = works.choices[at];
      els.root.hidden = !choice;
      if (!choice) return;
      this.w.text(els.key, names.upgrade[at] ?? '');
      this.w.text(els.name, choice.name);
      this.w.text(els.note, choice.note);
      this.w.text(els.line, choice.line);
      this.w.flag(els.root, 'no', !choice.enabled);
      this.w.flag(els.root, 'asked', choice.asked);
      this.w.attr(els.root, 'aria-disabled', String(!choice.enabled));
    });
    this.made.hidden = !works.made;
    this.w.text(this.madeName, works.made?.name ?? '');
    this.w.text(this.madeLine, works.made?.line ?? '');
    this.w.text(this.none, works.none);
    this.w.text(this.said, works.said);
  }
}
