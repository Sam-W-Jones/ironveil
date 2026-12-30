import type { PadFrame } from './gamepad';

/**
 * Lets a controller work the screens over the game, which are ordinary web
 * pages made for the keyboard: the cross and left stick press the arrow
 * keys, A presses Enter and B presses Esc.
 */
export function pressScreenKeys({ pressed, step }: PadFrame, screens: HTMLElement): void {
  if (step.y !== 0) send(step.y > 0 ? 'ArrowDown' : 'ArrowUp', screens);
  else if (step.x !== 0) send(step.x > 0 ? 'ArrowRight' : 'ArrowLeft', screens);
  if (pressed.has('south')) send('Enter', screens);
  if (pressed.has('east') || pressed.has('start')) send('Escape', screens);
}

function send(code: string, screens: HTMLElement): void {
  const active = document.activeElement;
  const target = active instanceof HTMLElement && screens.contains(active) ? active : document.body;
  const event = new KeyboardEvent('keydown', { code, key: code, bubbles: true, cancelable: true });
  const free = target.dispatchEvent(event);
  // The browser presses a button only for a real key.
  if (code === 'Enter' && free && target instanceof HTMLButtonElement) target.click();
}
