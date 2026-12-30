import { el } from '../bay/bayDom';
import { parseSeed } from '../sim/rng';
import { frame } from './dom';
import type { MenuScreen } from './menuHost';
import { choice, entry, nudging } from './rows';

/** A build to start from, as the screen shows it. */
export interface StartingBuild {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  /** What opens it, or null once it is open. */
  readonly closed: string | null;
  /** The highest threat level it may be played at: 0 until it has won. */
  readonly open: number;
  /** The level chosen last, never past `open`. */
  readonly level: number;
}

export interface NewRunAsks {
  /** The build under the focus has changed: the stage shows it. */
  look(id: string): void;
  /** Begins, on this seed, or on a new one for null, at a threat level. */
  begin(id: string, seed: number | null, level: number): void;
  /** A build's threat level has been chosen: it is remembered. */
  choose(id: string, level: number): void;
  close(): void;
}

/** Picks what to start with, and a seed for those who have one. */
export function newRunScreen(
  builds: () => readonly StartingBuild[],
  /** What each threat level adds, from level 1. */
  rules: readonly string[],
  /** Whether a run is in progress, which a new one takes the place of. */
  waiting: () => boolean,
  asks: NewRunAsks,
): MenuScreen {
  const { root, body } = frame('new', 'NEW RUN');
  let seedBox: HTMLInputElement | null = null;
  let wrong: HTMLElement | null = null;
  /** The levels chosen since the screen came up, by build. */
  const levels = new Map<string, number>();
  /** Where the threat row goes: it shows the open build looked at last. */
  const threat = el('div', 'menu-threat');
  /** The open build looked at last: Enter in the seed box begins with it. */
  let picked: string | null = null;
  /** Writes the level chosen to the row and the note already up, so a reader hears the note change. */
  let rewrite: (() => void) | null = null;

  const levelOf = ({ id, level, open }: StartingBuild): number =>
    Math.min(levels.get(id) ?? level, open);
  /** Chooses a build's level, and remembers it. */
  const setLevel = (build: StartingBuild, level: number): void => {
    levels.set(build.id, level);
    asks.choose(build.id, level);
  };
  const pickedBuild = (): StartingBuild | undefined =>
    builds().find(({ id, closed }) => id === picked && closed === null);

  /** The threat row for the build picked, or a line on how to open the first level. */
  const showThreat = (): void => {
    const build = pickedBuild();
    threat.replaceChildren();
    rewrite = null;
    if (!build) return;
    if (build.open === 0) {
      const line = el('p', 'menu-note menu-threat-note', {}, threat);
      line.textContent = `Win a run with the ${build.name} build to open threat level 1.`;
      return;
    }
    const options = Array.from({ length: build.open + 1 }, (_, n) => ({
      value: n,
      text: String(n),
    }));
    const note = el('p', 'menu-note menu-threat-note', { role: 'status' });
    const list = el('ol', 'menu-rules', { 'aria-label': 'Rules from the levels before' });
    const describe = (): void => {
      const level = levelOf(build);
      const rule = rules[level - 1] ?? '';
      // The newest rule is in the note, so the list holds only those before it.
      note.textContent =
        level === 0
          ? `${build.name}, threat level 0. No rule added.`
          : `${build.name}, threat level ${level}. New rule: ${rule.charAt(0).toLowerCase()}${rule.slice(1)}`;
      const before = rules.slice(0, Math.max(0, level - 1)).map((text) => {
        const item = el('li', '');
        item.textContent = text;
        return item;
      });
      list.replaceChildren(...before);
    };
    const row = choice(
      'Threat level',
      options,
      () => levelOf(build),
      (level) => {
        setLevel(build, level);
        describe();
      },
    );
    describe();
    rewrite = () => {
      row.refresh();
      describe();
    };
    threat.append(row.root, note, list);
  };

  const begin = (id: string): void => {
    const typed = seedBox?.value.trim() ?? '';
    const seed = typed === '' ? null : parseSeed(typed);
    if (typed !== '' && seed === null) {
      if (wrong) wrong.textContent = 'A seed is a whole number from 0 to 4294967295';
      seedBox?.focus();
      return;
    }
    const build = builds().find((each) => each.id === id);
    asks.begin(id, seed, build ? levelOf(build) : 0);
  };

  const enter = (): void => {
    const typed = seedBox?.value ?? '';
    levels.clear();
    const list = el('nav', 'menu-list', { 'aria-label': 'Starting builds' });
    for (const build of builds()) {
      const { id, name, description, closed, open } = build;
      const button = entry(name, () => closed === null && begin(id), closed ?? description);
      button.dataset.build = id;
      // Left and right on an open build change its level, as they do on the row under the builds.
      if (!closed && open > 0) {
        nudging(button, (way) => {
          const level = Math.min(open, Math.max(0, levelOf(build) + way));
          if (level === levelOf(build)) return;
          setLevel(build, level);
          // The note stays where it is, as a reader hears only what changes in it.
          if (picked === id && rewrite) rewrite();
          else showThreat();
        });
      }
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
    showThreat();
    body.replaceChildren(list, threat, line, wrong);
    const back = entry('Back', asks.close, 'Esc');
    back.classList.add('menu-back');
    body.append(back);
  };

  return {
    name: 'new',
    root,
    enter,
    back: asks.close,
    focused(to) {
      const id = to.dataset.build;
      if (!id) return;
      if (!to.classList.contains('closed') && picked !== id) {
        picked = id;
        showThreat();
      }
      asks.look(id);
    },
  };
}
