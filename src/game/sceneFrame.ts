import type { Tuning } from '../config/tuning';
import { SKIP_HINT } from '../input/skipping';
import type { SceneRun } from '../stage/scenes/sceneRun';
import { frameOf } from './pageLayers';
import './sceneFrame.css';

/** How long the bars take to come in, in seconds. They go as the camera goes back to the fight. */
const COME_IN = 0.28;

/** What lies over the picture while a cutscene plays: a bar above and below, words at the foot, and how to skip it. */
export class SceneFrame {
  private readonly root = document.createElement('div');
  private readonly words = line('scene-words');
  private readonly under = line('scene-under');
  private readonly skip = line('scene-skip');
  private readonly bars = [line('scene-bar'), line('scene-bar scene-foot')];

  constructor(
    private readonly screen: HTMLElement,
    /** The canvas whose edges the picture has. */
    private readonly canvas: () => HTMLElement,
    private readonly look: Tuning['scenes'],
  ) {
    this.root.id = 'scene';
    this.root.hidden = true;
    const caption = document.createElement('div');
    caption.className = 'scene-caption';
    caption.append(this.words, this.under);
    this.root.append(...this.bars, caption, this.skip);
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
    const caption = run.caption;
    write(this.words, caption?.text ?? '');
    write(this.under, caption?.under ?? '');
    write(this.skip, hint ? SKIP_HINT : '');
    this.skip.style.opacity = (1 - run.home).toFixed(2);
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
