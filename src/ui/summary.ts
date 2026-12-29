import type { World } from '../sim/world';
import { STEPS_PER_SECOND } from '../sim/time';
import './fonts.css';
import './summary.css';

/** What the end of a run shows. */
export interface SummaryModel {
  readonly won: boolean;
  /** Where it ended. */
  readonly place: string;
  readonly rows: readonly (readonly [label: string, value: string])[];
}

/** A length of play as minutes and seconds. */
export function clockText(steps: number): string {
  const seconds = Math.floor(steps / STEPS_PER_SECOND);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** Null while the run goes on, and in the sandbox. */
export function summaryModel(world: World): SummaryModel | null {
  const { run, content } = world;
  if (!run?.ended) return null;
  const { stats } = run;
  const sector = content.sectors[run.sector];
  return {
    won: run.ended === 'won',
    place: `Sector ${run.sector + 1} of ${content.sectors.length}, ${sector?.name ?? ''}`,
    rows: [
      ['Time', clockText(stats.steps)],
      ['Rooms cleared', String(stats.roomsCleared)],
      ['Enemies destroyed', String(stats.kills)],
      ['Parts fitted', String(stats.partsFitted)],
      ['Damage taken', String(stats.damageTaken)],
      ['Seed', String(run.seed)],
    ],
  };
}

/** What the summary asks for. */
export interface SummaryAsks {
  /** A run on a new seed. */
  again(): void;
  /** The same seed once more. */
  same(): void;
}

/**
 * The end of a run, as HTML over the last moment of the fight. It waits a
 * moment before it takes a key, so that one pressed in the fight does not
 * send you past it.
 */
export class Summary {
  private readonly root = document.createElement('section');
  private readonly abort = new AbortController();
  private shown = false;
  /** Set once it takes keys. */
  private ready = false;
  private timer = 0;

  constructor(
    host: HTMLElement,
    private readonly asks: SummaryAsks,
    /** How long after the end it appears, in milliseconds. */
    private readonly delayMs: () => number,
  ) {
    this.root.className = 'summary';
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', 'The end of the run');
    this.root.hidden = true;
    host.append(this.root);
    window.addEventListener('keydown', (event) => this.press(event), {
      signal: this.abort.signal,
    });
  }

  /** Call each frame: it shows itself when the run ends and hides when a new one begins. */
  update(world: World): void {
    const model = summaryModel(world);
    if (!model) {
      if (this.shown) this.hide();
      return;
    }
    if (this.shown) return;
    this.shown = true;
    this.fill(model);
    this.timer = window.setTimeout(() => {
      this.root.hidden = false;
      this.ready = true;
      this.root.querySelector('button')?.focus({ preventScroll: true });
    }, this.delayMs());
  }

  private hide(): void {
    window.clearTimeout(this.timer);
    this.shown = this.ready = false;
    this.root.hidden = true;
  }

  private fill({ won, place, rows }: SummaryModel): void {
    const title = make('h2', won ? 'RUN COMPLETE' : 'MECH LOST');
    const list = make('dl', '');
    for (const [label, value] of rows) list.append(make('dt', label), make('dd', value));
    const again = button('New run', 'Enter', () => this.asks.again());
    const same = button('Same seed', 'R', () => this.asks.same());
    const keys = make('div', '');
    keys.className = 'summary-keys';
    keys.append(again, same);
    const panel = make('div', '');
    panel.className = 'summary-panel';
    panel.append(title, make('p', place), list, keys);
    this.root.classList.toggle('won', won);
    this.root.replaceChildren(panel);
  }

  private press(event: KeyboardEvent): void {
    if (!this.ready || event.repeat) return;
    // Enter on a button presses that button, so it is left to the browser.
    const onButton = event.target instanceof HTMLButtonElement && this.root.contains(event.target);
    if (event.code === 'KeyR') this.asks.same();
    else if (!onButton && (event.code === 'Enter' || event.code === 'NumpadEnter')) {
      this.asks.again();
    }
  }

  dispose(): void {
    window.clearTimeout(this.timer);
    this.abort.abort();
    this.root.remove();
  }
}

function make(tag: string, text: string): HTMLElement {
  const element = document.createElement(tag);
  element.textContent = text;
  return element;
}

function button(text: string, key: string, press: () => void): HTMLButtonElement {
  const element = document.createElement('button');
  element.type = 'button';
  const hint = make('kbd', key);
  element.append(make('span', text), hint);
  element.addEventListener('click', press);
  return element;
}
