import type { Page } from 'playwright/test';

/** What the layout checks of the refit bay found wrong, in words. */

interface Spot {
  readonly text: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** What the page says of itself: every line of text of the bay, where it is, and whether it is cut short. */
interface Layout {
  readonly texts: readonly Spot[];
  readonly cut: readonly string[];
  readonly name: Spot | null;
  readonly frame: Spot | null;
  readonly origin: { readonly x: number; readonly y: number };
  readonly size: { readonly width: number; readonly height: number };
}

/** Reads every visible piece of text in the open bay, by line, with its place in the page. */
export function readLayout(page: Page): Promise<Layout> {
  return page.evaluate((): Layout => {
    const root = document.querySelector('#bay > .bay');
    if (!root) throw new Error('the bay is not on the page');
    const at = root.getBoundingClientRect();
    const spot = (text: string, r: DOMRect): Spot => ({
      text,
      x: r.left,
      y: r.top,
      width: r.width,
      height: r.height,
    });
    const texts: Spot[] = [];
    const cut: string[] = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const words = node.textContent?.trim() ?? '';
      const parent = node.parentElement;
      // `.bay-said` is for a screen reader alone, and is not drawn.
      if (!words || !parent || parent.closest('[hidden], [aria-hidden="true"], .bay-said'))
        continue;
      const style = getComputedStyle(parent);
      if (style.visibility === 'hidden' || style.display === 'none') continue;
      if (style.textOverflow === 'ellipsis' || parent.scrollWidth > parent.clientWidth + 1) {
        if (parent.clientWidth > 0) cut.push(words);
      }
      const range = document.createRange();
      range.selectNodeContents(node);
      // One box a line, so that wrapped text does not count the empty corners.
      for (const line of range.getClientRects()) {
        if (line.width > 0 && line.height > 0) texts.push(spot(words, line));
      }
    }
    const name = root.querySelector('.bay-name')?.getBoundingClientRect();
    const frame = root.querySelector('.bay-anchor')?.getBoundingClientRect();
    return {
      texts,
      cut,
      name: name ? spot('name', name) : null,
      frame: frame ? spot('frame', frame) : null,
      origin: { x: at.left, y: at.top },
      size: { width: at.width, height: at.height },
    };
  });
}

const overlap = (a: Spot, b: Spot): number => {
  const across = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const down = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return across > 0 && down > 0 ? across * down : 0;
};

/** The troubles with the bay's words: text lying over text, cut short, or off the page. */
export function wordProblems(layout: Layout): string[] {
  const problems: string[] = layout.cut.map((text) => `"${text}" is cut short`);
  const { texts, size, origin } = layout;
  texts.forEach((a, i) => {
    const inside =
      a.x >= origin.x - 1 &&
      a.y >= origin.y - 1 &&
      a.x + a.width <= origin.x + size.width + 1 &&
      a.y + a.height <= origin.y + size.height + 1;
    if (!inside) problems.push(`"${a.text}" is off the page`);
    for (const b of texts.slice(i + 1)) {
      // Two lines of one text, a pixel of leading apart, are not over each other.
      if (overlap(a, b) > 4) problems.push(`"${a.text}" lies over "${b.text}"`);
    }
  });
  return problems;
}
