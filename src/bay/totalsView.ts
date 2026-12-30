import { bar, el, Writer, type Bar } from './bayDom';
import type { BayTotal } from './bayInfo';

/** The mech's totals, and its exposure when it has any. */
const MOST_TOTALS = 7;

interface TotalEls {
  readonly root: HTMLElement;
  readonly label: HTMLElement;
  readonly value: HTMLElement;
  readonly unit: HTMLElement;
  readonly delta: HTMLElement;
  readonly bar: Bar;
}

/** The totals along the foot of the bay. */
export class TotalsView {
  private readonly root: HTMLElement;
  private readonly totals: TotalEls[] = [];

  constructor(
    parent: Element,
    private readonly w: Writer,
  ) {
    this.root = el('section', 'bay-totals', { 'aria-label': 'Mech totals' }, parent);
    for (let i = 0; i < MOST_TOTALS; i++) this.totals.push(this.build());
  }

  private build(): TotalEls {
    const root = el('div', 'bay-t', {}, this.root);
    const label = el('span', '', {}, root);
    const value = el('b', '', {}, root);
    const text = el('i', '', {}, value);
    const unit = el('small', '', {}, value);
    const delta = el('em', '', {}, root);
    return { root, label, value: text, unit, delta, bar: bar(root) };
  }

  show(totals: readonly BayTotal[]): void {
    this.w.flag(this.root, 'exposed', totals.length === MOST_TOTALS);
    this.totals.forEach((els, i) => {
      const total = totals[i];
      els.root.hidden = !total;
      if (!total) return;
      this.w.text(els.label, total.over ? `${total.label}, over the limit` : total.label);
      this.w.text(els.value, total.text);
      this.w.text(els.unit, total.unit);
      this.w.text(els.delta, total.delta);
      this.w.tone(els.delta, total.change);
      this.w.flag(els.root, 'over', total.over);
      this.w.setBar(els.bar, total.share, total.afterShare ?? total.share);
    });
  }
}
