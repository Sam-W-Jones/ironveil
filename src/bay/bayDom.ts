import type { Change } from './bayStats';

/**
 * Small tools for building the bay's elements once and writing to them
 * only when a value changed, so a frame with nothing new touches no DOM.
 */

const SVG = 'http://www.w3.org/2000/svg';

type Attrs = Readonly<Record<string, string>>;

/** Makes an element, with its class and attributes, inside `parent`. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
  attrs: Attrs = {},
  parent?: Element,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
  parent?.append(node);
  return node;
}

/**
 * A button. `label` names one that shows only a picture; '' leaves its own
 * words to do it. A click does not give it the keyboard's focus, so Enter
 * stays with the game, but Tab still reaches it.
 */
export function button(className: string, label: string, parent: Element): HTMLButtonElement {
  const node = el('button', className, { type: 'button' }, parent);
  if (label) node.setAttribute('aria-label', label);
  node.addEventListener('mousedown', (event) => event.preventDefault());
  return node;
}

/** An arrow for the previous and next buttons. */
export function chevron(path: string): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 18 28');
  svg.setAttribute('aria-hidden', 'true');
  const shape = document.createElementNS(SVG, 'path');
  shape.setAttribute('d', path);
  svg.append(shape);
  return svg;
}

/** A bar: the part in white, and the change in orange, or dashed grey for a loss. */
export interface Bar {
  readonly root: HTMLElement;
  readonly base: HTMLElement;
  readonly change: HTMLElement;
}

export function bar(parent: Element): Bar {
  const root = el('div', 'bay-bar', {}, parent);
  return { root, base: el('i', '', {}, root), change: el('u', '', {}, root) };
}

/** Writes to elements, skipping whatever they already hold. */
export class Writer {
  /** What each element holds, by what was written to it. */
  private readonly memo = new WeakMap<object, Record<string, string>>();

  /** Writes `value` under `key` on `node`, unless it is what is there already. */
  private put(node: object, key: string, value: string, write: () => void): void {
    const known = this.memo.get(node) ?? {};
    if (known[key] === value) return;
    known[key] = value;
    this.memo.set(node, known);
    write();
  }

  text(node: HTMLElement, value: string): void {
    this.put(node, 'text', value, () => {
      node.textContent = value;
    });
  }

  attr(node: Element, name: string, value: string): void {
    this.put(node, name, value, () => node.setAttribute(name, value));
  }

  /** Sets a property of the element's style. */
  style(node: HTMLElement, property: 'width' | 'left', value: string): void {
    this.put(node, property, value, () => {
      node.style[property] = value;
    });
  }

  /** Adds or takes off a class. classList does nothing when it is already so. */
  flag(node: Element, className: string, on: boolean): void {
    node.classList.toggle(className, on);
  }

  /** Colours a delta: orange for better, grey for worse. */
  tone(node: HTMLElement, change: Change | null): void {
    this.flag(node, 'up', change === 'better');
    this.flag(node, 'dn', change === 'worse');
  }

  /** Draws `was` in white up to the lesser of the two, and the difference after it. */
  setBar(target: Bar, was: number, now: number): void {
    const pct = (share: number): string => `${Math.round(share * 1000) / 10}%`;
    const low = Math.min(was, now);
    this.style(target.base, 'width', pct(low));
    this.style(target.change, 'left', pct(low));
    this.style(target.change, 'width', pct(Math.abs(now - was)));
    this.flag(target.change, 'dn', now < was);
  }
}
