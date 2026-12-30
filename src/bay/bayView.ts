import { bayHint, type InputNames } from '../input/names';
import type { RefitKeys } from '../input/refitKeys';
import type { SlotName } from '../sim/build';
import '../ui/fonts.css';
import { bar, button, chevron, el, Writer, type Bar } from './bayDom';
import { bindDrag, type Turn } from './bayDrag';
import type { BayModel, BayRow, BayTotal } from './bayInfo';
import { MAX_ROWS } from './bayStats';
import './bay.css';

/**
 * The refit bay's words, bars and buttons, as HTML over the 3D bay. It builds
 * its elements once; `show` is called every frame, so it writes to the page
 * only what changed since the last call and never reads layout (the two
 * boxes are measured when the page resizes). Clicks are asked of the game as
 * the keys they stand for: see `ask`.
 */

/** A rectangle in CSS pixels, relative to the parent the bay was made in. */
export interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

interface RowEls {
  readonly root: HTMLElement;
  readonly label: HTMLElement;
  readonly bar: Bar;
  readonly value: HTMLElement;
  readonly delta: HTMLElement;
}

interface TotalEls {
  readonly root: HTMLElement;
  readonly label: HTMLElement;
  readonly value: HTMLElement;
  readonly unit: HTMLElement;
  readonly delta: HTMLElement;
  readonly bar: Bar;
}

interface SlotEls {
  readonly root: HTMLButtonElement;
  readonly key: HTMLElement;
  readonly label: HTMLElement;
  readonly part: HTMLElement;
  readonly floor: HTMLElement;
  readonly offline: HTMLElement;
}

export type { Turn } from './bayDrag';

export class BayView {
  /** Where the drag has turned the mech to. The stage reads this each frame. */
  readonly turn: Turn = { yaw: 0, pitch: 0, velocity: 0, dragging: false };

  private readonly root: HTMLElement;
  private readonly frame: HTMLElement;
  private readonly abort = new AbortController();
  private readonly observer: ResizeObserver;
  private readonly stage: HTMLElement;
  private readonly anchor: HTMLElement;
  private readonly part: HTMLElement;
  private readonly slots: SlotEls[] = [];
  private readonly rows: RowEls[] = [];
  private readonly totals: TotalEls[] = [];
  private readonly totalsRow: HTMLElement;
  private readonly tiers = new Map<string, HTMLElement>();
  private readonly tierRow: HTMLElement;
  private readonly leaveKey: HTMLElement;
  private readonly hint: HTMLElement;
  private readonly count: HTMLElement;
  private readonly name: HTMLElement;
  private readonly prev: HTMLElement;
  private readonly next: HTMLElement;
  private readonly blurb: HTMLElement;
  private readonly equip: HTMLButtonElement;
  private readonly note: HTMLElement;
  private readonly remove: HTMLButtonElement;
  private readonly w = new Writer();
  /** The slot picked and whether the equip button works, as of the last show, for clicks. */
  private selected: SlotName | null = null;
  private canEquip = false;
  private boxes: { mech: Box; part: Box } = { mech: ZERO, part: ZERO };
  private shownShare = -1;

  constructor(
    parent: HTMLElement,
    private readonly ask: (keys: Partial<RefitKeys>) => void,
    /** How many radians each pixel dragged turns the mech. */
    dragTurn: () => number,
    /** What the keys or buttons in use are called. */
    private readonly names: () => InputNames,
  ) {
    // The bay fills its parent, so the parent must be a place to put it.
    if (getComputedStyle(parent).position === 'static') parent.style.position = 'relative';
    this.root = el(
      'div',
      'bay',
      { role: 'dialog', 'aria-label': 'Refit bay', 'aria-hidden': 'true' },
      parent,
    );
    this.frame = el('div', 'bay-f', {}, this.root);
    const f = this.frame;
    const signal = this.abort.signal;

    const drag = el('div', 'bay-drag', {}, f);
    bindDrag(drag, this.turn, dragTurn, signal);
    this.stage = el('div', 'bay-stage', {}, f);

    const head = el('header', 'bay-head', {}, f);
    el('h1', '', {}, head).textContent = 'REFIT  /  01';
    const close = button('bay-close', 'Close the bay', head);
    close.append('Close');
    this.leaveKey = el('b', '', {}, close);
    this.click(close, () => this.ask({ leave: true }));

    const nav = el('nav', 'bay-slots', { 'aria-label': 'Part slots' }, f);
    for (let i = 0; i < 6; i++) this.slots.push(this.buildSlot(nav));

    const hint = el('p', 'bay-hint', {}, f);
    hint.append('Drag to turn the mech.', document.createElement('br'));
    this.hint = el('span', '', {}, hint);

    this.part = el('section', 'bay-part', { 'aria-label': 'Selected part' }, f);
    this.anchor = el('div', 'bay-anchor', {}, this.part);
    const pick = el('div', 'bay-pick', {}, this.part);
    this.count = el('p', 'bay-count', {}, pick);
    this.prev = button('bay-prev', 'Previous part', pick);
    this.prev.append(chevron('M15 2 3 14l12 12'));
    this.name = el('h2', 'bay-name', { 'aria-live': 'polite' }, pick);
    this.next = button('bay-next', 'Next part', pick);
    this.next.append(chevron('m3 2 12 12L3 26'));
    this.click(this.prev, () => this.ask({ browse: -1 }));
    this.click(this.next, () => this.ask({ browse: 1 }));
    this.tierRow = el('div', 'bay-tiers', { role: 'group', 'aria-label': 'Tier' }, this.part);
    this.blurb = el('p', 'bay-blurb', {}, this.part);
    const stats = el('div', 'bay-stats', {}, this.part);
    for (let i = 0; i < MAX_ROWS; i++) this.rows.push(this.buildRow(stats));
    const act = el('div', 'bay-act', {}, this.part);
    this.equip = button('bay-equip', '', act);
    this.click(this.equip, () => {
      if (this.canEquip) this.ask({ confirm: true });
    });
    const side = el('div', 'bay-side', {}, act);
    this.remove = button('bay-remove', 'Remove the fitted part', side);
    this.remove.textContent = 'Remove';
    this.click(this.remove, () => this.ask({ remove: true }));
    this.note = el('p', 'bay-note', { 'aria-live': 'polite' }, act);

    const totals = el('section', 'bay-totals', { 'aria-label': 'Mech totals' }, f);
    this.totalsRow = totals;
    for (let i = 0; i < MOST_TOTALS; i++) this.totals.push(this.buildTotal(totals));

    this.observer = new ResizeObserver(() => this.measure());
    this.observer.observe(this.root);
    this.measure();
  }

  /** Where the mech is drawn, in CSS pixels from the parent's top left. */
  mechBox(): Box {
    return this.boxes.mech;
  }

  /** Where the part is drawn close up, in the same pixels. */
  partBox(): Box {
    return this.boxes.part;
  }

  /** Forgets the turn, for the next time the bay opens. */
  resetTurn(): void {
    Object.assign(this.turn, { yaw: 0, pitch: 0, velocity: 0, dragging: false });
  }

  /**
   * Shows the model, `share` of the way open (0 to 1). Cheap to call every
   * frame: only what differs from the last call is written.
   */
  show(model: BayModel, share: number): void {
    const open = Math.min(1, Math.max(0, share));
    this.setShare(open);
    if (open <= 0) return;
    this.selected = model.selected;
    this.canEquip = model.action.enabled;
    const names = this.names();
    this.w.text(this.leaveKey, names.back);
    this.w.text(this.hint, bayHint(names, model.canRemove));
    this.showSlots(model);
    this.showPart(model);
    this.showTotals(model.totals);
  }

  hide(): void {
    this.setShare(0);
    this.turn.dragging = false;
  }

  destroy(): void {
    this.abort.abort();
    this.observer.disconnect();
    this.root.remove();
  }

  // --- building ---

  private click(node: HTMLElement, run: () => void): void {
    node.addEventListener('click', run, { signal: this.abort.signal });
  }

  private buildSlot(parent: Element): SlotEls {
    const root = button('bay-slot', '', parent);
    root.removeAttribute('aria-label');
    const key = el('i', '', { 'aria-hidden': 'true' }, root);
    const label = el('b', '', {}, root);
    const small = el('small', '', {}, root);
    const part = el('span', '', {}, small);
    const floor = el('em', '', {}, small);
    const offline = el('em', 'off', {}, small);
    const slots = this.slots;
    this.click(root, () => {
      // The picked slot is picked again by its key to browse; a click does not.
      const at = slots.findIndex((s) => s.root === root);
      const slot = SLOT_BY_INDEX[at];
      if (slot && slot !== this.selected) this.ask({ pickSlot: slot });
    });
    return { root, key, label, part, floor, offline };
  }

  private buildRow(parent: Element): RowEls {
    const root = el('div', 'bay-row', {}, parent);
    const label = el('span', '', {}, root);
    const b = bar(root);
    const value = el('b', '', {}, root);
    const delta = el('em', '', {}, root);
    return { root, label, bar: b, value, delta };
  }

  private buildTotal(parent: Element): TotalEls {
    const root = el('div', 'bay-t', {}, parent);
    const label = el('span', '', {}, root);
    const value = el('b', '', {}, root);
    const text = el('i', '', {}, value);
    const unit = el('small', '', {}, value);
    const delta = el('em', '', {}, root);
    return { root, label, value: text, unit, delta, bar: bar(root) };
  }

  /** Reads the two boxes from the page's layout. Runs when the page resizes, never per frame. */
  private measure(): void {
    const at = (node: HTMLElement, within: HTMLElement | null): Box => ({
      x: node.offsetLeft + (within?.offsetLeft ?? 0),
      y: node.offsetTop + (within?.offsetTop ?? 0),
      width: node.offsetWidth,
      height: node.offsetHeight,
    });
    this.boxes = { mech: at(this.stage, null), part: at(this.anchor, this.part) };
  }

  // --- writing, only when changed ---

  private setShare(share: number): void {
    const rounded = Math.round(share * 1000) / 1000;
    if (rounded === this.shownShare) return;
    this.shownShare = rounded;
    this.root.style.setProperty('--bay-share', String(rounded));
    this.root.classList.toggle('on', rounded > 0);
    this.root.setAttribute('aria-hidden', rounded > 0 ? 'false' : 'true');
  }

  private showSlots(model: BayModel): void {
    model.slots.forEach((slot, i) => {
      const els = this.slots[i];
      if (!els) return;
      this.w.text(els.key, String(slot.key));
      this.w.text(els.label, slot.label);
      this.w.text(els.part, slot.part);
      this.w.text(els.floor, slot.onFloor > 0 ? `  ·  ${slot.onFloor} on the floor` : '');
      this.w.text(els.offline, slot.offline ? '  ·  offline' : '');
      this.w.attr(els.root, 'aria-current', String(slot.selected));
    });
  }

  private showPart(model: BayModel): void {
    const { shown, action } = model;
    this.w.text(this.count, shown ? shown.position + (shown.offline ? '  ·  OFFLINE' : '') : '');
    this.w.text(this.name, shown ? shown.name : 'Empty');
    this.w.text(this.blurb, shown ? shown.description : '');
    const off = !shown || shown.total <= 1;
    this.w.flag(this.prev, 'off', off);
    this.w.flag(this.next, 'off', off);
    this.showTiers(model);
    this.rows.forEach((els, i) => this.showRow(els, model.rows[i]));
    this.w.text(this.equip, action.label);
    this.w.flag(this.equip, 'done', action.label === 'EQUIPPED');
    this.w.flag(this.equip, 'no', !action.enabled && action.label !== 'EQUIPPED');
    this.w.attr(this.equip, 'aria-disabled', String(!action.enabled));
    this.w.text(this.note, action.note);
    this.w.flag(this.note, 'warn', action.refused);
    this.remove.hidden = !model.canRemove;
  }

  private showTiers(model: BayModel): void {
    if (this.tiers.size === 0) {
      for (const tier of model.tiers) {
        this.tiers.set(tier.id, el('span', '', {}, this.tierRow));
        this.w.text(this.tiers.get(tier.id) as HTMLElement, tier.label);
      }
    }
    for (const [id, node] of this.tiers) {
      const now = model.shown?.tier === id;
      // Nothing speaks of the Veil's tier until a part of it is in front of you.
      node.hidden = id === VEIL && !now;
      this.w.flag(node, 'now', now);
      this.w.flag(node, 'fit', now && model.shown?.fitted === true);
      this.w.attr(node, 'aria-current', String(now));
    }
  }

  private showRow(els: RowEls, row: BayRow | undefined): void {
    els.root.hidden = !row;
    if (!row) return;
    this.w.text(els.label, row.label);
    this.w.text(els.value, row.text);
    this.w.text(els.delta, row.delta);
    this.w.tone(els.delta, row.change);
    this.w.setBar(els.bar, row.fittedShare ?? row.share, row.share);
  }

  private showTotals(totals: readonly BayTotal[]): void {
    this.w.flag(this.totalsRow, 'exposed', totals.length === MOST_TOTALS);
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

/** The mech's totals, and its exposure when it has any. */
const MOST_TOTALS = 7;
const VEIL = 'veil';

const ZERO: Box = { x: 0, y: 0, width: 0, height: 0 };

const SLOT_BY_INDEX: readonly SlotName[] = ['core', 'legs', 'leftArm', 'rightArm', 'head', 'back'];
