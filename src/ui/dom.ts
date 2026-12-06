/**
 * Makes an element, sets its properties in the order given, and appends its
 * children. Order matters for inputs: a range input needs min, max and step
 * before its value, or the browser clamps the value to its default 0 to 100.
 */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  Object.assign(node, props);
  node.append(...children);
  return node;
}

/** One line of the panel: a name, a control, and an optional readout. */
export function row(name: string, title: string, ...parts: Node[]): HTMLDivElement {
  return el(
    'div',
    { className: 'row' },
    el('span', { className: 'name', textContent: name, title }),
    ...parts,
  );
}
