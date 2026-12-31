import type { InputNames } from '../input/names';
import { el } from '../bay/bayDom';

/** How far a press goes, as a share of what is in view of the page: a small step, and a large one. */
const STEP = 0.2;
const LEAP = 0.85;

/**
 * Reads on in a codex page too long for the screen, by keys or a controller:
 * once the page has the keyboard, what walks the list moves the page. While
 * there is more under its foot the page fades out there, and a line says how
 * to get to it.
 */
export class CodexReader {
  private readonly more: HTMLElement;
  private names: InputNames | null = null;

  constructor(
    private readonly page: HTMLElement,
    parent: HTMLElement,
    signal: AbortSignal,
  ) {
    // The page is read out whole, however much of it is in view.
    this.more = el('p', 'codex-more', { 'aria-hidden': 'true' }, parent);
    for (const what of ['scroll', 'focus', 'blur']) {
      page.addEventListener(what, () => this.look(), { signal, passive: true });
    }
    window.addEventListener('resize', () => this.look(), { signal });
  }

  /** What to call the keys from now on. */
  open(names: InputNames): void {
    this.names = names;
    this.look();
  }

  /** Back to the top, for another page. */
  top(): void {
    this.page.scrollTop = 0;
    this.look();
  }

  /**
   * Moves the page, if it has the keyboard and is longer than its place, and
   * returns whether it is both. `by` is as for the list: 1 or -1 for a step,
   * more for a leap, and no end for all the way.
   */
  move(by: number): boolean {
    const { page } = this;
    const { clientHeight: height, scrollHeight } = page;
    if (document.activeElement !== page || scrollHeight <= height + 1) return false;
    if (Number.isFinite(by))
      page.scrollTop += Math.sign(by) * height * (Math.abs(by) > 1 ? LEAP : STEP);
    else page.scrollTop = by > 0 ? scrollHeight : 0;
    return true;
  }

  /** Writes whether there is more. Runs when the page moves or changes, never per frame. */
  look(): void {
    const { page, more, names } = this;
    const left = page.scrollHeight - page.clientHeight - page.scrollTop;
    const isCut = left > 2;
    page.classList.toggle('cut', isCut);
    more.hidden = !isCut || !names;
    if (!names || !isCut) return;
    const reads = document.activeElement === page;
    more.textContent = reads ? `${names.move} to read on` : `${names.confirm} to read on`;
  }
}
