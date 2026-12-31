import { maySkip, WindowReturn } from '../input/skipping';
import { takesTyping } from './controls';

/** What a browser may still send of a press of a button or a finger after the first of it. */
const REST_OF_PRESS = [
  'mousedown',
  'pointerup',
  'mouseup',
  'touchstart',
  'touchend',
  'click',
  'auxclick',
  'dblclick',
  'contextmenu',
] as const;

/**
 * Waits for a press of any key, button or finger, and keeps all of it to
 * itself: not its repeats, its click or its letting go reaches anything
 * else, or the press that ends a cutscene would also fire, dash or open a
 * menu. Make it before anything else that listens on the window, but after
 * the sound, which any press may start.
 */
export class SkipPress {
  private waiting = false;
  /** The keys whose press was taken, until they are let go. */
  private readonly keys = new Set<string>();
  /** The mouse button, or 0 for a finger, whose press was taken, until its click or another press comes. */
  private button: number | null = null;
  private readonly abort = new AbortController();
  private readonly back = new WindowReturn(this.abort.signal);

  constructor(
    /** Presses outside it, as in the debug panel, are not for the game. */
    private readonly screen: HTMLElement,
    /** Told of a press. If it gives back false, the press goes on to everything else, as any would. */
    private readonly pressed: () => boolean,
  ) {
    const options = { capture: true, signal: this.abort.signal };
    window.addEventListener('keydown', (event) => this.key(event), options);
    window.addEventListener('keyup', (event) => this.letGo(event), options);
    window.addEventListener('pointerdown', (event) => this.point(event), options);
    // A key let go while the window is in the background never reports it. Captured, it would hear of buttons too.
    window.addEventListener('blur', () => this.keys.clear(), { signal: this.abort.signal });
    for (const type of REST_OF_PRESS) {
      window.addEventListener(type, (event) => this.rest(event), { ...options, passive: false });
    }
  }

  /** Begins to wait for a press, or stops. What was taken is still kept to the end of it. */
  wait(on: boolean): void {
    this.waiting = on;
  }

  dispose(): void {
    this.abort.abort();
  }

  private key(event: KeyboardEvent): void {
    const { code, repeat } = event;
    if (repeat && this.keys.has(code)) return swallow(event);
    this.keys.delete(code);
    if (!this.waiting) return;
    // A controller makes keys up for the menus (screenKeys.ts), and a stick is no press.
    if (!event.isTrusted) return swallow(event);
    // One held since before it began was meant for the game.
    if (repeat || !maySkip(event) || takesTyping(event.target)) return;
    if (!this.pressed()) return;
    this.keys.add(code);
    swallow(event);
  }

  private letGo(event: KeyboardEvent): void {
    if (this.keys.delete(event.code)) swallow(event);
  }

  private point(event: PointerEvent): void {
    this.button = null;
    if (!this.waiting || !this.isInside(event)) return;
    if (!this.back.isNow && !this.pressed()) return;
    this.button = event.button;
    swallow(event);
  }

  private rest(event: Event): void {
    if (this.button === null || !this.isInside(event)) return;
    // Enter, Space or a controller on a button of a menu makes a click as well, of no button at all.
    const isClick = event.type === 'click';
    if (isClick && (event as MouseEvent).detail === 0) return;
    // A finger's events name no button.
    const button = event instanceof MouseEvent ? event.button : this.button;
    if (button !== this.button) return;
    swallow(event);
    // That was the last of it.
    if (isClick) this.button = null;
  }

  private isInside({ target }: Event): boolean {
    return target instanceof Node && this.screen.contains(target);
  }
}

function swallow(event: Event): void {
  event.stopImmediatePropagation();
  if (event.cancelable) event.preventDefault();
}
