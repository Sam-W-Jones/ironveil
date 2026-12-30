import { el } from '../bay/bayDom';

/**
 * The entries of a menu, as HTML. Those that hold a value can be nudged:
 * one step left or right, by the arrow keys or a controller's stick.
 */

const nudges = new WeakMap<Element, (way: 1 | -1) => void>();

/** What a step sideways does to an entry, if anything. */
export const nudgeOf = (entry: Element): ((way: 1 | -1) => void) | undefined => nudges.get(entry);

/** Lets a step sideways change something on an entry that is not a row, as a build's threat level. */
export const nudging = (entry: Element, nudge: (way: 1 | -1) => void): void => {
  nudges.set(entry, nudge);
};

let ids = 0;

/** A plain entry, with a note under or beside it. */
export function entry(text: string, press: () => unknown, note = ''): HTMLButtonElement {
  const button = el('button', 'menu-entry', { type: 'button' });
  el('span', 'menu-label', {}, button).textContent = text;
  if (note) el('span', 'menu-note', {}, button).textContent = note;
  button.addEventListener('click', press);
  return button;
}

/** A value to set. `read` gives it as it is now, for `Row.refresh`. */
export interface Row {
  readonly root: HTMLElement;
  /** Writes the value to the page again. */
  refresh(): void;
}

function rowOf(label: string, tag: 'button' | 'div'): { root: HTMLElement; value: HTMLElement } {
  const root = el(tag, 'menu-row', tag === 'button' ? { type: 'button' } : {});
  el('span', 'menu-label', {}, root).textContent = label;
  return { root, value: el('span', 'menu-value', {}, root) };
}

/** A share from 0 to 1, in tenths, as a slider. */
export function slider(label: string, read: () => number, write: (value: number) => void): Row {
  const { root, value } = rowOf(label, 'div');
  const id = `menu-${(ids += 1)}`;
  root.querySelector('.menu-label')?.setAttribute('id', id);
  const range = { type: 'range', min: '0', max: '10', step: '1', 'aria-labelledby': id };
  const input = el('input', 'menu-slider', range);
  value.before(input);
  const refresh = (): void => {
    const tenths = Math.round(read() * 10);
    const text = tenths === 0 ? 'Off' : `${tenths * 10}%`;
    input.value = String(tenths);
    input.style.setProperty('--at', `${tenths * 10}%`);
    input.setAttribute('aria-valuetext', text);
    value.textContent = text;
  };
  const set = (tenths: number): void => {
    write(Math.min(10, Math.max(0, tenths)) / 10);
    refresh();
  };
  input.addEventListener('input', () => set(Number(input.value)));
  nudges.set(input, (way) => set(Math.round(read() * 10) + way));
  refresh();
  return { root, refresh };
}

/** One of a few values. A press takes the next, and the last leads back to the first. */
export function choice<T>(
  label: string,
  options: readonly {
    readonly value: T;
    readonly text: string;
    readonly colours?: readonly string[];
  }[],
  read: () => T,
  write: (value: T) => void,
): Row {
  const { root, value } = rowOf(label, 'button');
  const refresh = (): void => {
    const now = options.find((option) => option.value === read()) ?? options[0];
    if (!now) return;
    value.replaceChildren(
      ...(now.colours ?? []).map((colour) => {
        const dot = el('i', 'menu-dot', { 'aria-hidden': 'true' });
        dot.style.background = colour;
        return dot;
      }),
      now.text,
    );
    root.setAttribute('aria-label', `${label}: ${now.text}`);
  };
  const turn = (way: number): void => {
    const at = options.findIndex((option) => option.value === read());
    const next = options[(at + way + options.length) % options.length];
    if (next) write(next.value);
    refresh();
  };
  root.addEventListener('click', () => turn(1));
  root.classList.add('menu-choice');
  nudges.set(root, turn);
  refresh();
  return { root, refresh };
}

/** On or off. */
export function toggle(label: string, read: () => boolean, write: (on: boolean) => void): Row {
  const { root, value } = rowOf(label, 'button');
  root.setAttribute('role', 'switch');
  const refresh = (): void => {
    const on = read();
    root.setAttribute('aria-checked', String(on));
    value.textContent = on ? 'On' : 'Off';
  };
  const flip = (): void => {
    write(!read());
    refresh();
  };
  root.addEventListener('click', flip);
  nudges.set(root, flip);
  refresh();
  return { root, refresh };
}

/** A key. A press waits for a new one: `ask` is told, and the screen passes the key on. */
export function keyRow(label: string, read: () => string, ask: () => void): Row {
  const { root, value } = rowOf(label, 'button');
  const refresh = (): void => {
    root.classList.remove('waiting');
    value.textContent = read();
    root.setAttribute('aria-label', `${label}: ${read()}. Press to change`);
  };
  root.addEventListener('click', () => {
    root.classList.add('waiting');
    value.textContent = 'Press a key';
    ask();
  });
  refresh();
  return { root, refresh };
}

/** What cannot be changed, shown among what can: a line with no entry in it. */
export function fixedRow(label: string, text: string): Row {
  const { root, value } = rowOf(label, 'div');
  root.classList.add('fixed');
  value.textContent = `${text}  ·  fixed`;
  return { root, refresh: () => undefined };
}
