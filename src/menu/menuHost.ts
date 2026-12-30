import { nudgeOf } from './rows';

/** One screen of the menus. It stays on the page only while it is open. */
export interface MenuScreen {
  /** For the browser tests, and the page's own styles. */
  readonly name: string;
  readonly root: HTMLElement;
  /** Called each time it comes to the top, also when the one over it closes. */
  enter?(): void;
  /** What Esc or B does. Without it, they do nothing. */
  back?(): void;
  /** Takes a key before anything else does, as when a new one is being chosen. True if it did. */
  key?(event: KeyboardEvent): boolean;
  /** Takes the entry that has the focus: the title shows the mech of the build picked. */
  focused?(entry: HTMLElement): void;
}

/** What can take the focus. */
const ENTRIES = 'button:not(:disabled), input:not(:disabled), a[href]';

/**
 * Holds the open menu screens, the newest on top, and moves the focus about
 * in the top one by keys, or by a controller through screenKeys.ts. The focus is the browser's own,
 * so the mouse, Tab and screen readers all work as on any page.
 */
export class MenuHost {
  private readonly screens: { readonly screen: MenuScreen; focus: HTMLElement | null }[] = [];
  /** The keys that went down since the top screen came up, and may be held in it. */
  private readonly fresh = new Set<string>();
  private readonly abort = new AbortController();

  constructor(
    private readonly host: HTMLElement,
    /** Told which screen is now on top, or null when the last has closed. */
    private readonly changed: (top: MenuScreen | null) => void,
  ) {
    const { signal } = this.abort;
    window.addEventListener('keydown', (event) => this.key(event), { signal });
    // A click beside the entries keeps the focus where it was, or the keys would do nothing.
    host.addEventListener(
      'mousedown',
      (event) => {
        const { target } = event;
        if (!(target instanceof Element) || !this.top?.root.contains(target)) return;
        if (!target.closest('button, input, a, label')) event.preventDefault();
      },
      { signal },
    );
    host.addEventListener(
      'focusin',
      ({ target }) => {
        const top = this.screens.at(-1);
        if (!top || !(target instanceof HTMLElement) || !top.screen.root.contains(target)) return;
        top.focus = target;
        top.screen.focused?.(target);
      },
      { signal },
    );
  }

  get top(): MenuScreen | null {
    return this.screens.at(-1)?.screen ?? null;
  }

  /** Opens a screen over the ones there are. */
  open(screen: MenuScreen): void {
    this.screens.push({ screen, focus: null });
    this.host.append(screen.root);
    this.settle();
  }

  /** Closes the top screen, and goes back to the one under it. */
  close(): void {
    this.screens.pop()?.screen.root.remove();
    this.settle();
  }

  /** Closes them all, and opens `next` in their place, if given. */
  clear(next?: MenuScreen): void {
    for (const { screen } of this.screens.splice(0)) screen.root.remove();
    if (next) this.open(next);
    else this.settle();
  }

  /** Has the top screen make itself up again. The focus stays on its entry, or stays elsewhere, as in the codex. */
  refresh(): void {
    const top = this.screens.at(-1);
    if (!top) return;
    const { root } = top.screen;
    const held = root.contains(document.activeElement);
    top.screen.enter?.();
    top.focus = sameIn(root, top.focus);
    if (held) this.focus(top.focus ?? firstIn(root));
  }

  /** Puts the focus back in the top screen, after something over it has closed. */
  refocus(): void {
    const top = this.screens.at(-1);
    if (top) this.focus(sameIn(top.screen.root, top.focus) ?? firstIn(top.screen.root));
  }

  /** Moves the focus down (1) or up (-1), or changes the entry that has it by one to the right or left. */
  step(x: number, y: number): void {
    const top = this.screens.at(-1);
    if (!top) return;
    const entries = [...top.screen.root.querySelectorAll<HTMLElement>(ENTRIES)];
    const active = document.activeElement;
    const at = active instanceof HTMLElement ? entries.indexOf(active) : -1;
    if (at < 0) {
      if (x !== 0 || y !== 0) this.focus(top.focus ?? entries[0]);
      return;
    }
    if (y !== 0) {
      this.focus(entries[(at + y + entries.length) % entries.length]);
      return;
    }
    const nudge = active && nudgeOf(active);
    if (nudge) nudge(x > 0 ? 1 : -1);
    else if (x !== 0) this.focus(beside(entries, at, x));
  }

  back(): void {
    this.top?.back?.();
  }

  dispose(): void {
    this.abort.abort();
    this.clear();
  }

  private focus(entry: HTMLElement | undefined): void {
    entry?.focus({ preventScroll: true });
    entry?.scrollIntoView({ block: 'nearest' });
  }

  /** Shows only the top screen, and puts the focus where it was in it, or on its first entry. */
  private settle(): void {
    const top = this.screens.at(-1);
    for (const it of this.screens) it.screen.root.hidden = it !== top;
    this.fresh.clear();
    this.changed(top?.screen ?? null);
    if (!top) return;
    top.screen.enter?.();
    this.refocus();
  }

  private key(event: KeyboardEvent): void {
    const { top } = this;
    // The browser's own shortcuts stay its own.
    if (!top || event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey) return;
    const { target, code } = event;
    // The debug panel's own keys are its own.
    const ours = target === document.body || (target instanceof Node && this.host.contains(target));
    if (!ours) return;
    // Held down, Enter would press again and again, and so agree to whatever
    // comes next. Any key held since before this screen came up was meant for
    // something else: Space, let go, would press the entry with the focus.
    if (!event.repeat) this.fresh.add(code);
    else if (!this.fresh.has(code) || code === 'Enter' || code === 'NumpadEnter') {
      event.preventDefault();
      return;
    }
    if (top.key?.(event)) {
      event.preventDefault();
      return;
    }
    const typing = target instanceof HTMLInputElement && target.type === 'text';
    if (code === 'Escape') {
      if (!event.repeat) this.back();
    } else if (code === 'ArrowUp' || (code === 'KeyW' && !typing)) this.step(0, -1);
    else if (code === 'ArrowDown' || (code === 'KeyS' && !typing)) this.step(0, 1);
    else if (typing) return;
    else if (code === 'ArrowLeft' || code === 'KeyA') this.step(-1, 0);
    else if (code === 'ArrowRight' || code === 'KeyD') this.step(1, 0);
    else return;
    event.preventDefault();
  }
}

/** Where the focus begins on a screen. */
const firstIn = (root: HTMLElement): HTMLElement | undefined =>
  root.querySelector<HTMLElement>('[data-first]:not(:disabled)') ??
  root.querySelector<HTMLElement>(ENTRIES) ??
  undefined;

/** The entry that had the focus, or the one with the same words when the screen has made its list again. */
function sameIn(root: HTMLElement, had: HTMLElement | null): HTMLElement | null {
  if (!had || had.isConnected) return had;
  const label = labelOf(had);
  const entries = [...root.querySelectorAll<HTMLElement>(ENTRIES)];
  return entries.find((entry) => labelOf(entry) === label) ?? null;
}

const labelOf = (entry: HTMLElement): string =>
  entry.querySelector('.menu-label')?.textContent ?? '';

/** The entry next to the one at `at` on the same line, or itself when it is the last. */
function beside(entries: readonly HTMLElement[], at: number, way: number): HTMLElement | undefined {
  const own = entries[at];
  const next = entries[at + Math.sign(way)];
  const line = own?.closest('[data-line]');
  return next && line?.contains(next) ? next : own;
}
