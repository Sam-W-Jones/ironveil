import { el } from '../bay/bayDom';
import { SIGN_PIECES, type SignId } from '../game/signs';
import { frame } from './dom';
import type { HowToPlay, SignRow } from './howToPlayModel';
import type { MenuScreen } from './menuHost';
import { entry } from './rows';

/** How far a key or the stick scrolls the page, in lines of its text. */
const LINES = 3;

/**
 * The How to play page: a few short passages and a table of every action.
 * Its one entry is Back, which holds the focus. The page is meant to fit its
 * window; where it does not, the arrow keys and the stick scroll it, and so
 * does the wheel.
 */
export function howToPlayScreen(page: () => HowToPlay, close: () => void): MenuScreen {
  const { root, body } = frame('how', 'HOW TO PLAY');
  const text = el('div', 'menu-how-page', {}, body);
  const back = entry('Back', close, 'Esc');
  back.classList.add('menu-back');
  body.append(back);

  const enter = (): void => {
    const { columns, controls } = page();
    text.replaceChildren(
      ...columns.map((passages, i) => {
        const column = el('div', 'menu-how-column');
        for (const { heading, lines, signs } of passages) {
          const section = el('section', 'menu-how-section', { 'aria-label': heading }, column);
          el('h2', '', {}, section).textContent = heading;
          for (const line of lines) el('p', '', {}, section).textContent = line;
          if (signs) section.append(legend(signs));
        }
        // The controls close the second column, under the rest.
        if (i === columns.length - 1) column.append(table(controls));
        return column;
      }),
    );
  };

  return {
    name: 'how',
    root,
    enter,
    back: close,
    key({ code }) {
      const { scrollHeight, clientHeight } = text;
      // A page that fits has nothing to scroll: the keys go on to the menu.
      if (scrollHeight <= clientHeight) return false;
      const line = parseFloat(getComputedStyle(text).lineHeight) || 20;
      const by =
        code === 'ArrowDown' || code === 'KeyS'
          ? LINES * line
          : code === 'ArrowUp' || code === 'KeyW'
            ? -LINES * line
            : code === 'PageDown'
              ? clientHeight * 0.9
              : code === 'PageUp'
                ? -clientHeight * 0.9
                : 0;
      if (by === 0) return false;
      text.scrollBy({ top: by });
      return true;
    },
  };
}

/** The map's signs, each beside what it means. */
function legend(rows: readonly SignRow[]): HTMLElement {
  const list = el('ul', 'menu-how-signs');
  for (const { sign, colour, text } of rows) {
    const row = el('li', '', {}, list);
    row.append(picture(sign, colour));
    el('span', '', {}, row).textContent = text;
  }
  return list;
}

/** A sign as the HUD draws it. The words beside it say all that it does. */
function picture(sign: SignId, colour: string): SVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '-1 -1 2 2');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('fill', colour);
  for (const piece of SIGN_PIECES[sign]) {
    const shape = document.createElementNS(SVG, 'polygon');
    shape.setAttribute('points', piece.map(({ x, y }) => `${x},${y}`).join(' '));
    svg.append(shape);
  }
  return svg;
}

const SVG = 'http://www.w3.org/2000/svg';

/** Every action, with its key and its button. */
function table(rows: HowToPlay['controls']): HTMLElement {
  const section = el('section', 'menu-how-section menu-how-controls', { 'aria-label': 'Controls' });
  el('h2', '', {}, section).textContent = 'Controls';
  const grid = el('table', '', {}, section);
  const head = el('tr', '', {}, el('thead', '', {}, grid));
  for (const title of ['', 'Keyboard and mouse', 'Controller']) {
    el('th', '', { scope: 'col' }, head).textContent = title;
  }
  const rowsEl = el('tbody', '', {}, grid);
  for (const { action, keys, pad } of rows) {
    const row = el('tr', '', {}, rowsEl);
    el('th', '', { scope: 'row' }, row).textContent = action;
    el('td', '', {}, row).textContent = keys;
    el('td', '', {}, row).textContent = pad;
  }
  return section;
}
