import type { Tuning } from '../config/tuning';
import { SKIP_HINT } from '../input/skipping';
import type { SceneRun } from '../stage/scenes/sceneRun';
import { plateCss, SCREEN_INK, SCREEN_INK_UNDER, wordPx } from '../ui/wordsRule';
import { frameOf } from './pageLayers';
import './sceneFrame.css';

/** How long the bars take to come in, in seconds. They go as the camera goes back to the fight. */
const COME_IN = 0.28;

/** What lies over the picture while a cutscene plays: a bar above and below, words at the foot, and how to skip it. */
export class SceneFrame {
  private readonly root = document.createElement('div');
  private readonly caption = document.createElement('div');
  private readonly words = line('scene-words');
  private readonly under = line('scene-under');
  private readonly skip = line('scene-skip');
  private readonly bars = [line('scene-bar'), line('scene-bar scene-foot')];

  constructor(
    private readonly screen: HTMLElement,
    /** The canvas whose edges the picture has. */
    private readonly canvas: () => HTMLElement,
    private readonly look: Tuning['scenes'],
    /** The words' tuning, live: the Text setting changes it. */
    private readonly wordLook: Tuning['words'],
  ) {
    this.root.id = 'scene';
    this.root.hidden = true;
    this.caption.className = 'scene-caption';
    this.caption.append(this.words, this.under);
    this.root.append(...this.bars, this.caption, this.skip);
    // Under the menus, which one may open the moment a scene is over.
    screen.insertBefore(this.root, screen.querySelector('#menus'));
  }

  /** Shows how a scene stands now, or with null, takes it all away. */
  show(run: SceneRun | null, hint: boolean): void {
    this.root.hidden = run === null;
    if (!run) return;
    const { left, top, width, height } = frameOf(this.canvas(), this.screen);
    const { style } = this.root;
    style.left = `${left}px`;
    style.top = `${top}px`;
    style.width = `${width}px`;
    style.height = `${height}px`;
    const come = Math.min(1, run.shownFor / COME_IN);
    const share = this.look.bar * come * (2 - come) * (1 - run.home);
    for (const bar of this.bars) bar.style.height = `${(share * 100).toFixed(2)}%`;
    this.dress();
    const caption = run.caption;
    write(this.words, caption?.text ?? '');
    write(this.under, caption?.under ?? '');
    // The plate comes and goes with the words, softly.
    const { fadeInMs, fadeOutMs } = this.wordLook;
    const level = caption
      ? Math.max(0, Math.min(caption.age / (fadeInMs || 1), caption.left / (fadeOutMs || 1), 1))
      : 0;
    this.caption.style.setProperty('--level', level.toFixed(3));
    this.caption.hidden = !caption;
    write(this.skip, hint ? SKIP_HINT : '');
    this.skip.style.opacity = (1 - run.home).toFixed(2);
  }

  /** Sets the sizes, colours and plate the sheet reads. */
  private dress(): void {
    const words = this.wordLook;
    const { style } = this.root;
    style.setProperty('--ws', String(words.scale));
    style.setProperty('--least', `${wordPx(words.minPx, words)}px`);
    style.setProperty('--ink', SCREEN_INK);
    style.setProperty('--under', SCREEN_INK_UNDER);
    style.setProperty('--plate', plateCss(words));
  }

  /** What it says now, for the browser tests. */
  text(): string {
    return this.root.hidden ? '' : [this.words, this.under, this.skip].map(textOf).join(' ').trim();
  }
}

function line(className: string): HTMLElement {
  const element = document.createElement('div');
  element.className = className;
  return element;
}

const textOf = (element: HTMLElement): string => element.textContent;

function write(element: HTMLElement, text: string): void {
  if (element.textContent !== text) element.textContent = text;
}
