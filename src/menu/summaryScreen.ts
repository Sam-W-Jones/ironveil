import { el } from '../bay/bayDom';
import { frame } from './dom';
import type { MenuScreen } from './menuHost';
import { entry } from './rows';
import type { SummaryModel } from './summaryModel';

/** What the summary asks for. */
export interface SummaryAsks {
  /** A run on a new seed. */
  again(): void;
  /** The same seed once more. */
  same(): void;
  title(): void;
}

/** The end of a run, over the last moment of the fight. */
export function summaryScreen(
  { won, heading, place, rows, opens }: SummaryModel,
  asks: SummaryAsks,
  /** How much larger the Text setting makes its words. */
  scale = 1,
): MenuScreen {
  const { root, body } = frame('summary', heading);
  root.setAttribute('aria-label', 'The end of the run');
  root.classList.toggle('won', won);
  root.style.setProperty('--ws', String(scale));
  el('p', 'menu-place', {}, body).textContent = place;
  const list = el('dl', 'menu-facts', {}, body);
  for (const [label, value] of rows) {
    el('dt', '', {}, list).textContent = label;
    el('dd', '', {}, list).textContent = value;
  }
  if (opens) el('p', 'menu-place menu-opens', { role: 'status' }, body).textContent = opens;
  const keys = el('div', 'menu-across', { 'data-line': '' }, body);
  keys.append(
    entry('New run', asks.again),
    entry('Same seed', asks.same),
    entry('Title', asks.title),
  );
  return {
    name: 'summary',
    root,
    back: asks.title,
    key({ code, repeat }) {
      if (code !== 'KeyR' || repeat) return false;
      asks.same();
      return true;
    },
  };
}
