import { bayHint, type InputNames } from '../input/names';
import type { RefitKeys } from '../input/refitKeys';
import type { SlotName } from '../sim/build';
import { bar, button, chevron, el, Writer, type Bar } from './bayDom';
import { TotalsView } from './totalsView';
import { bindDrag, type Turn } from './bayDrag';
import type { BayModel, BayRow } from './bayInfo';
import { MAX_ROWS } from './bayStats';
import { PairsView } from './pairsView';
import { WorksView } from './worksView';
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

interface SlotEls {
  readonly root: HTMLButtonElement;
  readonly key: HTMLElement;
  readonly label: HTMLElement;
  readonly part: HTMLElement;
  readonly floor: HTMLElement;
  readonly offline: HTMLElement;
  readonly offered: HTMLElement;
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
  private readonly totals: TotalsView;
  private readonly works: WorksView;
  private readonly pairs: PairsView;
  private readonly tiers = new Map<string, HTMLElement>();
  private readonly tierRow: HTMLElement;
  private readonly leaveKey: HTMLElement;
  private readonly hint: HTMLElement;
  private readonly count: HTMLElement;
  private readonly name: HTMLElement;
  private readonly prev: HTMLElement;
  private readonly next: HTMLElement;
  private readonly tierLine: HTMLElement;
  private readonly modLine: HTMLElement;
  private readonly modName: HTMLElement;
  private readonly modWords: HTMLElement;
  private readonly vs: HTMLElement;
  private readonly offers: HTMLElement;
  private readonly cost: HTMLElement;
  private readonly blurb: HTMLElement;
  /** What the part shown goes with. */
  private readonly goes: HTMLElement;
  private readonly equip: HTMLButtonElement;
  private readonly refusal: HTMLElement;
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
    this.offers = el('p', 'bay-offers', {}, head);
    const hint = el('p', 'bay-hint', {}, head);
    el('span', 'bay-turn', {}, hint).textContent = 'Drag to turn the mech. ';
    this.hint = el('span', '', {}, hint);
    const close = button('bay-close', 'Close the bay', head);
    close.append('Close');
    this.leaveKey = el('b', '', {}, close);
    this.click(close, () => this.ask({ leave: true }));

    const nav = el('nav', 'bay-slots', { 'aria-label': 'Part slots' }, f);
    for (let i = 0; i < 6; i++) this.slots.push(this.buildSlot(nav));

    // Under the slots: what scrap can do for the part shown, and what being over a limit costs.
    const aside = el('div', 'bay-aside', {}, f);
    this.works = new WorksView(aside, this.w, ask, signal);
    this.cost = el('p', 'bay-cost', { 'aria-live': 'polite' }, aside);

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
    this.tierLine = el('p', 'bay-tierline', {}, this.part);
    this.modLine = el('p', 'bay-modline', {}, this.part);
    this.modName = el('b', '', {}, this.modLine);
    this.modWords = el('span', '', {}, this.modLine);
    this.vs = el('p', 'bay-vs', {}, this.part);
    this.blurb = el('p', 'bay-blurb', {}, this.part);
    this.goes = el('p', 'bay-goes', {}, this.part);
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
    this.refusal = el('p', 'bay-refusal', { 'aria-live': 'polite' }, act);
    this.note = el('p', 'bay-note', { 'aria-live': 'polite' }, act);

    this.pairs = new PairsView(f, this.w);
    this.totals = new TotalsView(f, this.w);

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
    this.w.text(this.offers, model.offers);
    this.showSlots(model);
    this.showPart(model);
    this.works.show(model.works, names);
    this.totals.show(model.totals);
    this.pairs.show(model.pairs.held);
    this.goes.hidden = !model.pairs.works;
    this.w.text(this.goes, model.pairs.works);
    this.w.text(
      this.cost,
      model.totals
        .map((total) => total.cost)
        .filter(Boolean)
        .join('  ·  '),
    );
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
    const offered = el('em', 'offered', {}, small);
    const slots = this.slots;
    this.click(root, () => {
      // The picked slot is picked again by its key to browse; a click does not.
      const at = slots.findIndex((s) => s.root === root);
      const slot = SLOT_BY_INDEX[at];
      if (slot && slot !== this.selected) this.ask({ pickSlot: slot });
    });
    return { root, key, label, part, floor, offline, offered };
  }

  private buildRow(parent: Element): RowEls {
    const root = el('div', 'bay-row', {}, parent);
    const label = el('span', '', {}, root);
    const b = bar(root);
    const value = el('b', '', {}, root);
    const delta = el('em', '', {}, root);
    return { root, label, bar: b, value, delta };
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
      this.w.flag(els.part, 'mod', slot.modified);
      this.w.flag(els.part, 'upgraded', slot.upgraded);
      this.w.text(els.floor, slot.onFloor > 0 ? `  ·  ${slot.onFloor} on the floor` : '');
      this.w.text(els.offline, slot.offline ? '  ·  offline' : '');
      this.w.text(els.offered, slot.offered > 0 ? `  ·  ${slot.offered} offered` : '');
      this.w.attr(els.root, 'aria-current', String(slot.selected));
    });
  }

  private showPart(model: BayModel): void {
    const { shown, action } = model;
    const marks = [shown?.offer ? 'OFFER' : '', shown?.offline ? 'OFFLINE' : ''];
    this.w.text(this.count, shown ? [shown.position, ...marks].filter(Boolean).join('  ·  ') : '');
    this.w.text(this.name, shown ? shown.name : 'Empty');
    // A long name is set smaller, so that it is not cut short between the arrows.
    this.w.flag(this.name, 'long', (shown?.name.length ?? 0) > LONG_NAME);
    this.w.flag(this.name, 'longer', (shown?.name.length ?? 0) > LONGER_NAME);
    this.w.flag(this.name, 'mod', shown?.mod != null);
    this.w.flag(this.name, 'upgraded', shown?.upgraded === true);
    this.w.text(this.tierLine, shown ? shown.tierLine : '');
    this.modLine.hidden = !shown?.mod;
    this.w.text(this.modName, shown?.mod?.name ?? '');
    this.w.text(this.modWords, shown?.mod?.line ?? '');
    this.vs.hidden = !shown?.vsPlain;
    this.w.text(this.vs, shown?.vsPlain ?? '');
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
    this.w.text(this.refusal, action.refusal);
    this.w.text(this.note, action.note);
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
}

const VEIL = 'veil';

/** Names longer than this are set in a smaller size. */
const LONG_NAME = 13;

/** Names longer than this are set smaller still: the longest modified ones. */
const LONGER_NAME = 19;

const ZERO: Box = { x: 0, y: 0, width: 0, height: 0 };

const SLOT_BY_INDEX: readonly SlotName[] = ['core', 'legs', 'leftArm', 'rightArm', 'head', 'back'];
