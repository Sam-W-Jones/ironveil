import { el } from '../bay/bayDom';
import { parseSeed } from '../sim/rng';
import { frame } from './dom';
import type { MenuScreen } from './menuHost';
import { entry } from './rows';

/** A build to start from, as the screen shows it. */
export interface StartingBuild {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  /** What opens it, or null once it is open. */
  readonly closed: string | null;
}

export interface NewRunAsks {
  /** The build under the focus has changed: the stage shows it. */
  look(id: string): void;
  /** Begins, on this seed, or on a new one for null. */
  begin(id: string, seed: number | null): void;
  close(): void;
}

/** Picks what to start with, and a seed for those who have one. */
export function newRunScreen(
  builds: () => readonly StartingBuild[],
  /** Whether a run is in progress, which a new one takes the place of. */
  waiting: () => boolean,
  asks: NewRunAsks,
): MenuScreen {
  const { root, body } = frame('new', 'NEW RUN');
  let seedBox: HTMLInputElement | null = null;
  let wrong: HTMLElement | null = null;

  const begin = (id: string): void => {
    const typed = seedBox?.value.trim() ?? '';
    const seed = typed === '' ? null : parseSeed(typed);
    if (typed !== '' && seed === null) {
      if (wrong) wrong.textContent = 'A seed is a whole number from 0 to 4294967295';
      seedBox?.focus();
      return;
    }
    asks.begin(id, seed);
  };

  const enter = (): void => {
    const typed = seedBox?.value ?? '';
    const list = el('nav', 'menu-list', { 'aria-label': 'Starting builds' });
    for (const { id, name, description, closed } of builds()) {
      const button = entry(name, () => closed === null && begin(id), closed ?? description);
      button.dataset.build = id;
      // One that is still closed can be looked at, but not begun: it says what opens it.
      if (closed) {
        button.setAttribute('aria-disabled', 'true');
        button.classList.add('closed');
      }
      list.append(button);
    }
    const line = el('label', 'menu-row menu-seed');
    el('span', 'menu-label', {}, line).textContent = 'Seed';
    const box = { type: 'text', inputmode: 'numeric', placeholder: 'Random', autocomplete: 'off' };
    seedBox = el('input', 'menu-text', { ...box, spellcheck: 'false', maxlength: '10' }, line);
    seedBox.value = typed;
    const warning = waiting() ? 'This takes the place of the run in progress' : '';
    seedBox.addEventListener('input', () => {
      // Written only when it changes, or a screen reader would say it at every key.
      if (wrong && wrong.textContent !== warning) wrong.textContent = warning;
    });
    seedBox.addEventListener('keydown', (event) => {
      if (event.code !== 'Enter' && event.code !== 'NumpadEnter') return;
      event.preventDefault();
      const first = builds().find(({ closed }) => closed === null);
      if (first) begin(picked ?? first.id);
    });
    wrong = el('p', 'menu-foot', { role: 'alert' });
    wrong.textContent = warning;
    body.replaceChildren(list, line, wrong);
    const back = entry('Back', asks.close, 'Esc');
    back.classList.add('menu-back');
    body.append(back);
  };

  /** The open build looked at last: Enter in the seed box begins with it. */
  let picked: string | null = null;
  return {
    name: 'new',
    root,
    enter,
    back: asks.close,
    focused(to) {
      const id = to.dataset.build;
      if (!id) return;
      if (!to.classList.contains('closed')) picked = id;
      asks.look(id);
    },
  };
}
