import { el, type Writer } from './bayDom';
import type { BayCoupling } from './pairsInfo';

/** The most couplings there is room for under the mech. A mech has room for few more. */
const MOST = 3;

interface Els {
  readonly root: HTMLElement;
  readonly found: HTMLElement;
  readonly name: HTMLElement;
  readonly line: HTMLElement;
}

/** The couplings the mech has, by name, under it: one you have just found comes up lit. */
export class PairsView {
  private readonly rows: Els[] = [];

  constructor(
    parent: Element,
    private readonly w: Writer,
  ) {
    const root = el('section', 'bay-pairs', { 'aria-label': 'Couplings', role: 'status' }, parent);
    for (let i = 0; i < MOST; i++) {
      const row = el('p', 'bay-pair', {}, root);
      row.hidden = true;
      const found = el('em', '', {}, row);
      const name = el('b', '', {}, row);
      const line = el('span', '', {}, row);
      this.rows.push({ root: row, found, name, line });
    }
  }

  show(held: readonly BayCoupling[]): void {
    // What is new comes first, so that it is never the one left out.
    const order = [...held].sort((a, b) => Number(b.found) - Number(a.found));
    this.rows.forEach(({ root, found, name, line }, i) => {
      const pair = order[i];
      root.hidden = !pair;
      this.w.flag(root, 'found', pair?.found === true);
      this.w.text(found, pair?.found ? 'Found' : '');
      this.w.text(name, pair?.name ?? '');
      this.w.text(line, pair?.line ?? '');
    });
  }
}
