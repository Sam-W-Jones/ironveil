import type { InputNames } from '../input/names';
import type { Content } from '../data/content';
import type { StudioScreen } from '../game/pictures';
import type { Counts } from '../save/runKeeper';
import {
  CODEX_KINDS,
  codexList,
  codexPage,
  entriesOf,
  entryAfter,
  type CodexKind,
  type CodexList,
  type CodexPage,
} from './codexModel';
import { CodexStage } from './codexStage';
import { CodexView } from './codexView';

/** What the codex needs of the game round it. */
export interface CodexGame {
  readonly content: Content;
  /** How often each thing has been met, up to this moment. */
  counts(): Counts;
  /** The couplings you have found, by id. */
  couplings(): Readonly<Record<string, number>>;
  /** Holds the world still while the codex is open. */
  hold(on: boolean): void;
  /** Gives the 3D canvas to a screen, or back to the game: returns the screen that had it. */
  present(screen: StudioScreen | null): StudioScreen | null;
  /** Whether nothing should move by itself: the system's reduced-motion setting. */
  still(): boolean;
  /** How many radians each pixel dragged turns the model. */
  dragTurn(): number;
  /** Whether this key is the one that opens the codex: it closes it as well. */
  isKey(code: string): boolean;
  /** What the keys, or a controller's buttons, are called. */
  names(): InputNames;
}

/** What the codex shows, for the browser tests. */
export interface CodexReport {
  readonly kind: CodexKind;
  /** The id of the page's part or enemy, which the page itself does not say. */
  readonly page: string;
  readonly known: boolean;
  /** The way the model faces, in radians. */
  readonly yaw: number;
}

/** How each key moves through the list, or through a page too long for the screen that has the keyboard. */
const STEPS: Readonly<Record<string, number>> = {
  ArrowUp: -1,
  KeyW: -1,
  ArrowDown: 1,
  KeyS: 1,
  PageUp: -8,
  PageDown: 8,
  Home: -Infinity,
  End: Infinity,
};

/** How each key moves between the two lists. */
const SIDES: Readonly<Record<string, number>> = {
  ArrowLeft: -1,
  KeyA: -1,
  ArrowRight: 1,
  KeyD: 1,
};

/**
 * The codex (plan, Phase 5): a screen over whatever is open, the game or a
 * menu, with a page for every part and enemy. It hides what is under it and
 * takes every key until it closes, and then gives both back as they were.
 */
export class Codex {
  private readonly view: CodexView;
  private readonly stage = new CodexStage();
  private readonly screen: StudioScreen;
  /** Set while it is open. */
  private visit: {
    readonly keys: AbortController;
    readonly lists: Readonly<Record<CodexKind, CodexList>>;
    readonly counts: Counts;
    readonly focused: Element | null;
    readonly under: StudioScreen | null;
    readonly onClosed: () => void;
  } | null = null;
  private kind: CodexKind = 'parts';
  /** The entry last looked at in each list, where the next visit begins. */
  private readonly at: Record<CodexKind, string | null> = { parts: null, enemies: null };
  private page: CodexPage | null = null;

  constructor(
    private readonly host: HTMLElement,
    private readonly game: CodexGame,
  ) {
    this.view = new CodexView(
      host,
      {
        pick: (at) => this.look((list) => entriesOf(list)[at]?.id ?? null),
        turnTo: (kind) => this.turnTo(kind),
        close: () => this.close(),
      },
      () => game.dragTurn(),
    );
    this.screen = {
      name: 'codex',
      draw: (studio, width, height, tuning, dt) => {
        const { page: subject, view } = this;
        if (!subject) return;
        const shot = { subject, box: view.box(), turn: view.turn, still: game.still() };
        this.stage.draw(studio, shot, width, height, game.content, tuning, dt);
      },
    };
  }

  get isOpen(): boolean {
    return this.visit !== null;
  }

  /** Opens it over whatever is on the screen. `onClosed` is called once it has closed. */
  open(onClosed: () => void = () => {}): void {
    if (this.visit) return;
    const { game, host, view } = this;
    const counts = game.counts();
    const lists = {
      parts: codexList('parts', game.content, counts),
      enemies: codexList('enemies', game.content, counts),
    };
    const keys = new AbortController();
    // Before anything else hears of a key, so that a menu under it does not act on it too.
    const options = { capture: true, signal: keys.signal };
    window.addEventListener('keydown', (event) => this.press(event), options);
    const focused = document.activeElement;
    game.hold(true);
    const under = game.present(this.screen);
    this.visit = { keys, lists, counts, focused, under, onClosed };
    // On top of any menu made after it.
    host.append(view.root);
    host.classList.add('under-codex');
    this.show();
    view.open(game.names());
  }

  close(): void {
    const { visit, view } = this;
    if (!visit) return;
    this.visit = null;
    visit.keys.abort();
    view.hide();
    this.stage.clear();
    this.host.classList.remove('under-codex');
    this.game.present(visit.under);
    this.game.hold(false);
    if (visit.focused instanceof HTMLElement) visit.focused.focus({ preventScroll: true });
    visit.onClosed();
  }

  report(): CodexReport | null {
    const { page, visit } = this;
    if (!visit || !page) return null;
    return { kind: page.kind, page: page.id, known: page.known, yaw: this.stage.yaw };
  }

  /** Turns to an entry of the open list, by its id. */
  private look(choose: (list: CodexList, now: string | null) => string | null): void {
    const { visit, kind, at } = this;
    if (!visit) return;
    at[kind] = choose(visit.lists[kind], at[kind]);
    this.show();
  }

  private turnTo(kind: CodexKind): void {
    this.kind = kind;
    this.show();
  }

  private show(): void {
    const { visit, kind, at, game, view } = this;
    if (!visit) return;
    const { lists, counts } = visit;
    const list = lists[kind];
    const entry = entryAfter(list, at[kind], 0);
    at[kind] = entry.id;
    this.page = codexPage(list, entry.id, game.content, counts, game.couplings());
    view.show(Object.values(lists), list, this.page);
  }

  private press(event: KeyboardEvent): void {
    const { target, code } = event;
    const inside = target instanceof Node && this.view.root.contains(target);
    // Keys typed into the debug panel beside the game are its own.
    if (!inside && target !== document.body) return;
    // The browser's own shortcuts are left alone.
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    event.stopImmediatePropagation();
    if (code === 'Tab') this.view.focusNext(event.shiftKey ? -1 : 1);
    else if (code === 'Escape' || this.game.isKey(code)) {
      // One held down since it opened the codex must not close it.
      if (!event.repeat) this.close();
    } else if (code in STEPS) {
      if (!this.view.readOn(STEPS[code]))
        this.look((list, now) => entryAfter(list, now, STEPS[code]).id);
    } else if (code in SIDES) {
      const to = CODEX_KINDS.indexOf(this.kind) + SIDES[code];
      const kind = CODEX_KINDS[to];
      if (kind) this.view.focusAfterTurn(() => this.turnTo(kind));
    } else if (code === 'Enter' || code === 'NumpadEnter') {
      // On a button, Enter presses it.
      if (target instanceof HTMLButtonElement) return;
      this.view.focusPage();
    } else return;
    event.preventDefault();
  }
}
