import { el } from '../bay/bayDom';
import type { CodexPage } from './codexModel';

/**
 * Writes the elite traits an enemy may have, each with its sign, or the
 * upgrades a part may have, the modifiers it has been met with and its
 * couplings: under a heading, a name and its words. A page that says the same
 * as before is left as it is.
 */
export function writeNotes(host: HTMLElement, page: CodexPage): void {
  const { traits, traitsNote, upgrades, mods, couplings } = page;
  const lists = [
    { title: 'As an elite', notes: traits },
    { title: 'Upgrades', notes: upgrades },
    { title: 'Met with', notes: mods },
    { title: 'Couplings', notes: couplings },
  ].filter(({ notes }) => notes.length > 0);
  const same = JSON.stringify([lists, traitsNote]);
  if (host.dataset.written === same) return;
  host.dataset.written = same;
  host.hidden = lists.length === 0;
  host.replaceChildren();
  for (const { title, notes } of lists) {
    el('h3', '', {}, host).textContent = title;
    const list = el('dl', '', {}, host);
    for (const { label, text } of notes) {
      el('dt', '', {}, list).textContent = label;
      el('dd', '', {}, list).textContent = text;
    }
  }
  if (traitsNote) el('p', 'codex-late', {}, host).textContent = traitsNote;
}
