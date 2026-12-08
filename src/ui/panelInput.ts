/** Keys a focused slider or number box uses for itself. */
const CONTROL_KEYS = new Set([
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'PageUp',
  'PageDown',
  'Home',
  'End',
]);

/**
 * Keeps the panel and the game from fighting over the keyboard and mouse.
 * Phaser listens on the whole window, so without these a focused slider's
 * arrow keys would also move the mech, and clicking the panel would fire.
 */
export function guardPanelInput(panel: HTMLElement): void {
  panel.addEventListener('keydown', (event) => {
    const target = event.target;
    const isPicker = target instanceof HTMLSelectElement;
    const isControl =
      isPicker ||
      (target instanceof HTMLInputElement && (target.type === 'range' || target.type === 'number'));
    // Only keydown is stopped, never keyup: a stopped keyup would leave the
    // game thinking a key is still held.
    if (isControl && CONTROL_KEYS.has(event.code)) event.stopPropagation();
    // A focused picker jumps to the part whose name starts with a typed
    // letter, so moving with A would fit the autocannon. Keep the letters for
    // the game.
    if (isPicker && event.key.length === 1) event.preventDefault();
  });

  // The wheel over a focused number box changes its value. Let go of the box
  // first, so the wheel scrolls the panel as it does everywhere else.
  panel.addEventListener(
    'wheel',
    (event) => {
      const target = event.target;
      if (isNumberBox(target) && document.activeElement === target) target.blur();
    },
    { passive: true },
  );

  // Phaser treats a mouse press anywhere on the page as a press on the game.
  panel.addEventListener('mousedown', (event) => event.stopPropagation());

  // A clicked button keeps focus, so Space would press it again instead of
  // reaching the game. Let go of it straight away.
  panel.addEventListener('click', (event) => {
    const target = event.target;
    const isButton =
      target instanceof HTMLButtonElement ||
      (target instanceof HTMLInputElement && target.type === 'checkbox');
    if (isButton) target.blur();
  });

  // Clicking anywhere outside the panel hands the keyboard back to the game.
  document.addEventListener('pointerdown', (event) => {
    const active = document.activeElement;
    const outside = !(event.target instanceof Node && panel.contains(event.target));
    if (outside && active instanceof HTMLElement && panel.contains(active)) active.blur();
  });
}

export function isNumberBox(target: EventTarget | null): target is HTMLInputElement {
  return target instanceof HTMLInputElement && target.type === 'number';
}
