import type { InputNames } from '../input/names';
import { bar, button, el, Writer, type Bar } from '../bay/bayDom';
import { bindDrag, type Turn } from '../bay/bayDrag';
import type { Box } from '../bay/bayView';
import '../bay/bay.css';
import { entriesOf, type CodexKind, type CodexList, type CodexPage } from './codexModel';
import './codex.css';

/** What the codex's page asks for. */
export interface CodexAsks {
  /** Turn to an entry, by its place in the list. */
  pick(at: number): void;
  /** Turn to the other list. */
  turnTo(kind: CodexKind): void;
  close(): void;
}

/** One of the page's numbers. */
interface RowEls {
  readonly root: HTMLElement;
  readonly label: HTMLElement;
  readonly value: HTMLElement;
  readonly bar: Bar;
}

const PANEL = 'codex-panel';
const optionId = (at: number): string => `codex-${at}`;

/**
 * The codex's words, lists and buttons, as HTML over the 3D studio. Its type,
 * lines and colours are the refit bay's. The list is one stop for Tab, with
 * the page after it, and says itself which entry is picked. An entry you have
 * not met carries nothing that would name it, not even its id.
 */
export class CodexView {
  readonly root: HTMLElement;
  /** What dragging has done to the model. */
  readonly turn: Turn = { yaw: 0, pitch: 0, velocity: 0, dragging: false };
  private readonly abort = new AbortController();
  private readonly observer: ResizeObserver;
  private readonly w = new Writer();
  private readonly close: HTMLElement;
  private readonly closeKey: HTMLElement;
  private readonly hint: HTMLElement;
  private readonly tabs = new Map<CodexKind, { root: HTMLElement; count: HTMLElement }>();
  private readonly panel: HTMLElement;
  private readonly list: HTMLElement;
  private readonly stage: HTMLElement;
  private readonly drag: HTMLElement;
  private readonly page: HTMLElement;
  private readonly position: HTMLElement;
  private readonly name: HTMLElement;
  private readonly tier: HTMLElement;
  private readonly tierLine: HTMLElement;
  private readonly traits: HTMLElement;
  private readonly blurb: HTMLElement;
  private readonly note: HTMLElement;
  private readonly stats: HTMLElement;
  private readonly count: HTMLElement;
  private readonly rows: RowEls[] = [];
  private options: HTMLElement[] = [];
  /** The list whose entries are on the page. */
  private filled: CodexList | null = null;
  private stageBox: Box = { x: 0, y: 0, width: 0, height: 0 };

  constructor(
    host: HTMLElement,
    private readonly asks: CodexAsks,
    /** How many radians each pixel dragged turns the model. */
    dragTurn: () => number,
  ) {
    const { signal } = this.abort;
    const dialog = { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Codex' };
    this.root = el('div', 'codex', dialog, host);
    this.root.hidden = true;
    const f = el('div', 'bay-f codex-f', {}, this.root);
    this.drag = el('div', 'bay-drag', { role: 'img' }, f);
    bindDrag(this.drag, this.turn, dragTurn, signal);
    this.stage = el('div', 'codex-stage', {}, f);

    const head = el('header', 'bay-head', {}, f);
    el('h1', '', {}, head).textContent = 'CODEX';
    this.close = button('bay-close', 'Close the codex', head);
    this.close.append('Close');
    this.closeKey = el('b', '', {}, this.close);
    this.close.addEventListener('click', () => asks.close(), { signal });

    const side = el('div', 'codex-side', {}, f);
    const tabs = el('div', 'codex-tabs', { role: 'tablist', 'aria-label': 'Lists' }, side);
    for (const kind of ['parts', 'enemies'] as const)
      this.tabs.set(kind, this.buildTab(kind, tabs));
    this.panel = el('div', 'codex-panel', { id: PANEL, role: 'tabpanel' }, side);
    this.list = el('div', 'codex-list', { role: 'listbox', tabindex: '0' }, this.panel);
    this.list.addEventListener('click', (event) => this.click(event), { signal });
    this.hint = el('p', 'codex-hint', {}, side);

    this.page = el('article', 'codex-page', { tabindex: '0' }, f);
    this.position = el('p', 'bay-count', {}, this.page);
    this.name = el('h2', 'bay-name', { id: 'codex-name' }, this.page);
    this.tier = el('p', 'codex-tier', {}, this.page);
    this.tierLine = el('p', 'codex-tierline', {}, this.page);
    this.blurb = el('p', 'codex-blurb', { id: 'codex-blurb' }, this.page);
    this.page.setAttribute('aria-labelledby', 'codex-name');
    this.page.setAttribute('aria-describedby', 'codex-blurb');
    this.stats = el('dl', 'codex-stats', {}, this.page);
    this.traits = el('section', 'codex-traits', {}, this.page);
    this.note = el('p', 'codex-note', {}, this.page);
    this.count = el('p', 'codex-times', {}, this.page);

    // A press on empty space keeps the keyboard where it was.
    this.root.addEventListener(
      'mousedown',
      (event) => {
        const at = event.target;
        if (at instanceof Element && !at.closest('.codex-list, .codex-page'))
          event.preventDefault();
      },
      { signal },
    );
    this.observer = new ResizeObserver(() => this.measure());
    this.observer.observe(this.root);
  }

  /** Where the model goes, in CSS pixels from the codex's top left. */
  box(): Box {
    return this.stageBox;
  }

  /** Shows the codex, and gives its list the keyboard. */
  open({ back, move }: InputNames): void {
    this.closeKey.textContent = back;
    this.hint.textContent = `${move} to browse. ${back} closes.`;
    this.root.hidden = false;
    Object.assign(this.turn, { yaw: 0, pitch: 0, velocity: 0, dragging: false });
    this.measure();
    this.focusList();
  }

  hide(): void {
    this.root.hidden = true;
    this.turn.dragging = false;
  }

  focusList(): void {
    this.list.focus({ preventScroll: true });
  }

  focusPage(): void {
    this.page.focus({ preventScroll: true });
  }

  /** Turns to the other list. A tab that has the keyboard hands it to the one now open. */
  focusAfterTurn(turn: () => void): void {
    const onTab = [...this.tabs.values()].some(({ root }) => root === document.activeElement);
    turn();
    if (onTab) this.openTab()?.focus({ preventScroll: true });
  }

  /** Moves the keyboard to the next stop, or the one before, going round. */
  focusNext(by: 1 | -1): void {
    const stops = [this.close, this.openTab(), this.list, this.page].filter((node) => !!node);
    const at = stops.findIndex((node) => node === document.activeElement);
    const next = at < 0 ? this.list : stops[(at + by + stops.length) % stops.length];
    next?.focus({ preventScroll: true });
  }

  private openTab(): HTMLElement | undefined {
    return [...this.tabs.values()].find(({ root }) => root.tabIndex === 0)?.root;
  }

  /** Writes both lists' counts, the open list and its page. */
  show(lists: readonly CodexList[], open: CodexList, page: CodexPage): void {
    for (const { kind, known, total } of lists) {
      const tab = this.tabs.get(kind);
      if (!tab) continue;
      const now = kind === open.kind;
      this.w.text(tab.count, `${known} / ${total}`);
      this.w.attr(tab.root, 'aria-selected', String(now));
      this.w.attr(tab.root, 'tabindex', now ? '0' : '-1');
    }
    this.fill(open);
    this.pick(open, page);
    this.write(page);
  }

  destroy(): void {
    this.abort.abort();
    this.observer.disconnect();
    this.root.remove();
  }

  private buildTab(kind: CodexKind, parent: Element): { root: HTMLElement; count: HTMLElement } {
    const root = button('codex-tab', '', parent);
    for (const [name, value] of [
      ['id', `codex-tab-${kind}`],
      ['role', 'tab'],
      ['aria-controls', PANEL],
    ]) {
      root.setAttribute(name, value);
    }
    root.append(kind === 'parts' ? 'Parts' : 'Enemies');
    const count = el('small', '', {}, root);
    const { signal } = this.abort;
    root.addEventListener('click', () => this.asks.turnTo(kind), { signal });
    return { root, count };
  }

  private click(event: MouseEvent): void {
    const { target } = event;
    const option = target instanceof Element ? target.closest('[role=option]') : null;
    const at = this.options.findIndex((node) => node === option);
    if (at >= 0) this.asks.pick(at);
  }

  /** Builds the list's entries again when it is another list, or more is known. */
  private fill(list: CodexList): void {
    if (this.filled === list) return;
    this.filled = list;
    this.options = [];
    this.list.setAttribute('aria-label', list.label);
    this.panel.setAttribute('aria-labelledby', `codex-tab-${list.kind}`);
    const groups = list.groups.map(({ label, entries }, i) => {
      const heading = `codex-group-${i}`;
      const group = el('div', 'codex-group', { role: 'group', 'aria-labelledby': heading });
      el('div', 'codex-heading', { id: heading }, group).textContent = label;
      for (const { name, known } of entries) {
        const id = optionId(this.options.length);
        const option = el('div', 'codex-entry', { id, role: 'option' }, group);
        option.textContent = name;
        if (!known) {
          option.classList.add('unknown');
          option.setAttribute('aria-label', 'Not met yet');
        }
        this.options.push(option);
      }
      return group;
    });
    this.list.replaceChildren(...groups);
    this.list.scrollTop = 0;
  }

  /** Marks the page's entry in the list, and brings it into view. */
  private pick(list: CodexList, page: CodexPage): void {
    const at = entriesOf(list).findIndex(({ id }) => id === page.id);
    this.options.forEach((option, i) => this.w.attr(option, 'aria-selected', String(i === at)));
    this.w.attr(this.list, 'aria-activedescendant', optionId(at));
    const option = this.options[at];
    // The first of a group brings its heading with it.
    const before = option?.previousElementSibling;
    if (before?.className === 'codex-heading') before.scrollIntoView({ block: 'nearest' });
    option?.scrollIntoView({ block: 'nearest' });
  }

  private write(page: CodexPage): void {
    this.w.text(this.position, page.position);
    this.w.text(this.name, page.name);
    this.w.text(this.tier, page.tier);
    this.w.text(this.tierLine, page.tierLine);
    this.writeTraits(page);
    this.w.text(this.blurb, page.description);
    this.w.text(this.note, page.note);
    this.note.hidden = page.note === '';
    this.w.text(this.count, page.count);
    this.w.flag(this.page, 'unknown', !page.known);
    const model = page.known ? page.name : 'something you have not met';
    this.w.attr(this.drag, 'aria-label', `3D view of ${model}. Drag to turn it.`);
    // An unknown page's heading is a dash, which a screen reader may pass over.
    if (page.known) this.name.removeAttribute('aria-label');
    else this.name.setAttribute('aria-label', 'Not met yet');
    while (this.rows.length < page.rows.length) this.rows.push(this.buildRow());
    this.rows.forEach((els, i) => {
      const row = page.rows[i];
      els.root.hidden = !row;
      this.w.text(els.label, row?.label ?? '');
      this.w.text(els.value, row?.text ?? '');
      this.w.setBar(els.bar, row?.share ?? 0, row?.share ?? 0);
    });
  }

  /**
   * The elite traits an enemy may have, each with its sign, or the upgrades a
   * part may have and the modifiers it has been met with, each with what it
   * does: under a heading, a name and its words.
   */
  private writeTraits(page: CodexPage): void {
    const { traits, traitsNote, upgrades, mods, couplings } = page;
    const lists = [
      { title: 'As an elite', notes: traits },
      { title: 'Upgrades', notes: upgrades },
      { title: 'Met with', notes: mods },
      { title: 'Couplings', notes: couplings },
    ].filter(({ notes }) => notes.length > 0);
    const same = JSON.stringify([lists, traitsNote]);
    if (this.traits.dataset.written === same) return;
    this.traits.dataset.written = same;
    this.traits.hidden = lists.length === 0;
    this.traits.replaceChildren();
    for (const { title, notes } of lists) {
      el('h3', '', {}, this.traits).textContent = title;
      const list = el('dl', '', {}, this.traits);
      for (const { label, text } of notes) {
        el('dt', '', {}, list).textContent = label;
        el('dd', '', {}, list).textContent = text;
      }
    }
    if (traitsNote) el('p', 'codex-late', {}, this.traits).textContent = traitsNote;
  }

  private buildRow(): RowEls {
    const root = el('div', 'codex-row', {}, this.stats);
    const label = el('dt', '', {}, root);
    const value = el('dd', '', {}, root);
    // The bar only draws what the number says.
    const meter = el('dd', 'codex-meter', { 'aria-hidden': 'true' }, root);
    return { root, label, value, bar: bar(meter) };
  }

  /** Reads where the model goes from the page's layout. Runs when the page resizes, never per frame. */
  private measure(): void {
    const { offsetLeft: x, offsetTop: y, offsetWidth: width, offsetHeight: height } = this.stage;
    this.stageBox = { x, y, width, height };
  }
}
