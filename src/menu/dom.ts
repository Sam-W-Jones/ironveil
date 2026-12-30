import { el } from '../bay/bayDom';

/** A screen's frame: a dialog with a heading over what it holds. */
export function frame(name: string, heading: string): { root: HTMLElement; body: HTMLElement } {
  const attributes = { role: 'dialog', 'aria-modal': 'true', 'aria-label': heading };
  const root = el('section', `menu menu-${name}`, attributes);
  const inner = el('div', 'menu-f', {}, root);
  el('h1', 'menu-heading', {}, inner).textContent = heading;
  return { root, body: el('div', 'menu-body', {}, inner) };
}
