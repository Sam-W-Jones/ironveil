import type Phaser from 'phaser';
import type { Tuning } from '../config/tuning';
import type { Point } from '../data/schemas';
import { isBound, type Bindings } from '../input/bindings';
import { Controllers, padAim, type PadFrame, type PadLike, type PadTarget } from '../input/gamepad';
import type { Device } from '../input/names';
import {
  NO_REFIT_KEYS,
  PRESSES,
  refitKeysFor,
  refitKeysOf,
  type RefitKeys,
} from '../input/refitKeys';
import { pressScreenKeys } from '../input/screenKeys';

/** MouseEvent.button for the left button, which fires. */
const LEFT_BUTTON = 0;
/** MouseEvent.button for the right button, which also dashes. */
const RIGHT_BUTTON = 2;

export interface Vec {
  readonly x: number;
  readonly y: number;
}

/** Presses that wait for the game to ask for them, once each. */
type Press = 'dash' | 'ability' | 'codex' | 'pause' | 'fire';

/** Movement from the keys held: -1, 0 or 1 on each axis. Opposite keys cancel out. */
export function moveFromKeys(held: ReadonlySet<string>, keys: Bindings): Vec {
  const any = (action: 'left' | 'right' | 'up' | 'down'): number =>
    Number([...held].some((code) => isBound(keys, action, code)));
  return { x: any('right') - any('left'), y: any('down') - any('up') };
}

/** What the controls ask of the page around them. */
export interface ControlsPage {
  /** The element holding the canvas. Mouse buttons count only over it, never over the debug panel. */
  readonly gameArea: HTMLElement;
  /** Holds the screens that lie over the game, which a controller works too. */
  readonly screens: HTMLElement;
  /** Which keys do what, now. */
  keys(): Bindings;
  /** Every controller, or null in each place that has none. */
  pads(): readonly (PadLike | null)[];
}

/**
 * The keyboard, the pointer and a controller, read from the page rather than
 * through Phaser. Phaser reads keys by the letter they type, which moves
 * WASD around on other layouts, and follows the pointer only while it is
 * over the canvas. Aim should keep tracking when the pointer leaves the game
 * area.
 *
 * The listeners sit on the window, as Phaser's do, so the debug panel's
 * guards (src/ui/panelInput.ts) keep its keys from these as well.
 */
export class Controls {
  /** What you touched last: the prompts and the aim follow it. */
  device: Device = 'keys';
  private readonly held = new Set<string>();
  /** The pointer's last position on the page, or null before it first moves. */
  private pointer: { pageX: number; pageY: number } | null = null;
  /** What was pressed since the game last asked. */
  private readonly pressed = new Set<Press>();
  /** While a screen over the game takes the keys, no press reaches the game. */
  private resting = false;
  /** The refit keys pressed since the game last asked. Of two that ask for the same thing, the last wins. */
  private refitKeys = NO_REFIT_KEYS;
  /** Whether the left button is down, after being pressed over the game area: also while a screen lies over it. */
  private fireHeld = false;
  /** The same of the right button. */
  private dashClicked = false;
  /** Whether the trigger that is held has ended a screen or a cutscene, and so does nothing else until it is let go. */
  private triggerSpent = false;
  /** Whether the controller in use has gone, and you have touched nothing else since. */
  private lost = false;
  private readonly controllers = new Controllers();
  /** The controller this frame, or null without one. */
  private pad: PadFrame | null = null;
  /** Whether the refit bay was open at the last look. */
  private wasInBay = false;
  /** Where the right stick last pointed, in radians, and how far it was pushed. */
  private stick: { angle: number; push: number } | null = null;
  private readonly abort = new AbortController();

  constructor(
    private readonly page: ControlsPage,
    private readonly tuning: Tuning['pad'],
  ) {
    const options = { signal: this.abort.signal };
    const { gameArea } = page;
    window.addEventListener('keydown', (event) => this.press(event), options);
    window.addEventListener('keyup', (event) => this.release(event), options);
    // A key let go while the window is in the background never reports it.
    window.addEventListener(
      'blur',
      () => {
        this.held.clear();
        this.fireHeld = false;
        this.dashClicked = false;
        this.forget();
      },
      options,
    );
    // A press can arrive without a move before it, for example from a touch.
    const track = (event: PointerEvent): void => {
      // Browsers report a move when the page changes under a pointer that is still.
      const { pointer } = this;
      if (pointer?.pageX !== event.pageX || pointer.pageY !== event.pageY) this.device = 'keys';
      this.pointer = { pageX: event.pageX, pageY: event.pageY };
      // In case a button was let go where the page could not see it.
      if ((event.buttons & 1) === 0) this.fireHeld = false;
      if ((event.buttons & 2) === 0) this.dashClicked = false;
    };
    window.addEventListener('pointermove', track, options);
    window.addEventListener(
      'pointerdown',
      (event) => {
        track(event);
        this.lost = false;
      },
      options,
    );
    // mousedown, not pointerdown, which skips a button pressed while another
    // is held.
    const button = (event: MouseEvent): void => {
      if (event.button === LEFT_BUTTON) this.fireHeld = true;
      if (event.button === RIGHT_BUTTON) this.dashClicked = true;
      if (this.resting) return;
      this.device = 'keys';
      if (event.button === RIGHT_BUTTON) this.pressed.add('dash');
      if (event.button === LEFT_BUTTON) this.pressed.add('fire');
    };
    gameArea.addEventListener('mousedown', button, options);
    // Letting go anywhere stops firing, even over the debug panel.
    window.addEventListener(
      'mouseup',
      (event) => {
        if (event.button === LEFT_BUTTON) this.fireHeld = false;
        if (event.button === RIGHT_BUTTON) this.dashClicked = false;
      },
      options,
    );
    // The right button dashes, so it must not open the browser's menu.
    gameArea.addEventListener('contextmenu', (event) => event.preventDefault(), options);
  }

  /**
   * Reads the controller, `ms` after the last time. Call it once a frame,
   * also while a screen lies over the game, since it works those as well.
   * In the refit bay its buttons do the bay's work.
   */
  poll(ms: number, inBay: boolean): void {
    const pads = this.page.pads();
    // Also where there is a second one: nobody may be holding that.
    if (this.controllers.hasLost(pads) && this.device === 'pad') {
      this.device = 'keys';
      // In a cutscene the pause waits until it is over.
      this.lost = !inBay;
    }
    // The stick you walked to the part with must not walk through the bay too.
    if (inBay && !this.wasInBay) this.controllers.forget();
    this.wasInBay = inBay;
    const frame = this.controllers.read(pads, ms, this.tuning);
    this.pad = frame;
    if (!frame?.firing) this.triggerSpent = false;
    if (!frame) return;
    if (frame.active) {
      this.device = 'pad';
      this.lost = false;
    }
    const { pressed, right } = frame;
    if (this.resting) {
      pressScreenKeys(frame, this.page.screens);
      return;
    }
    if (right.x !== 0 || right.y !== 0) {
      this.stick = { angle: Math.atan2(right.y, right.x), push: Math.hypot(right.x, right.y) };
    }
    if (pressed.has('start')) this.pressed.add('pause');
    if (pressed.has('select')) this.pressed.add('codex');
    if (inBay) {
      this.askRefit(refitKeysOf(frame));
      return;
    }
    if (pressed.has('west')) this.askRefit({ interact: true });
    if (pressed.has('south') || pressed.has('rightBumper')) this.pressed.add('dash');
    if (pressed.has('leftBumper')) this.pressed.add('ability');
  }

  /** Whether a button of a controller went down at the last look, whoever it was for. */
  padPressed(): boolean {
    return (this.pad?.pressed.size ?? 0) > 0;
  }

  /** Drops every press the game has not taken yet. Keys still held stay held. */
  forget(): void {
    this.pressed.clear();
    this.refitKeys = NO_REFIT_KEYS;
  }

  /**
   * Stops taking presses while a screen lies over the game, or starts again
   * with none waiting. What is held all through it, or pressed meanwhile and
   * taken by nothing else, then does again what holding it does.
   */
  rest(on: boolean): void {
    // A pull seen in the same frame as the end is the one that made it end.
    const { pressed } = this.pad ?? {};
    const pulled = pressed?.has('rightTrigger') || pressed?.has('leftTrigger');
    if (!on && this.resting && pulled) this.triggerSpent = true;
    this.resting = on;
    this.controllers.forget();
    this.forget();
  }

  move(): Vec {
    const { left } = this.pad ?? {};
    if (left && (left.x !== 0 || left.y !== 0)) return left;
    return moveFromKeys(this.held, this.page.keys());
  }

  /**
   * Whether something was pressed since this was last asked, and forgets the
   * press. A press and release between two frames still counts.
   */
  take(press: Exclude<Press, 'fire'>): boolean {
    const pressed = this.pressed.delete(press);
    if (press !== 'pause' || !this.lost) return pressed;
    this.lost = false;
    return true;
  }

  /** The refit keys pressed since this was last asked, and forgets them. */
  takeRefit(): RefitKeys {
    const keys = this.refitKeys;
    this.refitKeys = NO_REFIT_KEYS;
    return keys;
  }

  /** Asks something of the refit bay, as its key would: for a click in it. */
  askRefit(keys: Partial<RefitKeys>): void {
    this.refitKeys = { ...this.refitKeys, ...keys };
  }

  /**
   * Whether the gun should fire: the left button or a trigger is held, or
   * the button was clicked since this was last asked. Forgets the click, so
   * a click too quick for any frame to see still fires once.
   */
  takeFire(): boolean {
    return this.pressed.delete('fire') || this.holdingFire();
  }

  /** Whether the left button or a trigger is held, without taking a click. */
  holdingFire(): boolean {
    return this.fireHeld || (!this.triggerSpent && (this.pad?.firing ?? false));
  }

  /** Whether a dash button is held: the key, the right button or the pad's, for a dash that skates on. */
  holdingDash(): boolean {
    const code = this.page.keys().dash;
    return this.held.has(code) || this.dashClicked || (this.pad?.dashing ?? false);
  }

  /** Where the controller aims from `from`, helped toward `targets`, or null before it first aims. */
  aimFrom(from: Point, targets: Iterable<PadTarget>): Point | null {
    const { stick } = this;
    return stick && padAim(from, stick.angle, stick.push, targets, this.tuning);
  }

  /** How far the right stick is pushed now, and which way: the view leans with it. */
  push(): Vec {
    return this.pad?.right ?? { x: 0, y: 0 };
  }

  /**
   * The pointer in the game's own pixels, where the view runs from 0 to its
   * width and height. It can lie outside the view. Null before it first moves.
   */
  pointerInView(scale: Phaser.Scale.ScaleManager): Vec | null {
    if (!this.pointer) return null;
    const x = scale.transformX(this.pointer.pageX);
    const y = scale.transformY(this.pointer.pageY);
    // A canvas squeezed to nothing, such as by the debug panel in a very
    // narrow window, turns the pointer into infinity. There is no view to
    // point into then.
    return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
  }

  destroy(): void {
    this.abort.abort();
  }

  private press(event: KeyboardEvent): void {
    // A controller works the screens by keys it makes up: see screenKeys.ts.
    if (event.isTrusted) {
      this.device = 'keys';
      this.lost = false;
    }
    const { code, repeat, target } = event;
    // Keys typed into a box are meant for the box, and one a screen has
    // already acted on, such as the Esc that closed it, is not for the game.
    // The debug panel keeps letters from its pickers, but for the game's sake.
    const spent = event.defaultPrevented && !(target instanceof HTMLSelectElement);
    if (spent || takesTyping(target)) return;
    // Enter and Space on a button of the bay's, reached by Tab, press that button.
    if (target instanceof HTMLButtonElement && PRESSES.has(code)) return;
    this.held.add(code);
    if (this.resting) return;
    const keys = this.page.keys();
    const dash = isBound(keys, 'dash', code);
    // Holding a key presses it once, not again with every repeat.
    if (!repeat) {
      if (dash) this.pressed.add('dash');
      if (isBound(keys, 'ability', code)) this.pressed.add('ability');
      if (isBound(keys, 'codex', code)) this.pressed.add('codex');
      if (code === 'Escape') this.pressed.add('pause');
      const refit = refitKeysFor(code, keys);
      if (refit) this.askRefit(refit);
    }
    // These keys would also scroll the page or the debug panel, and Space
    // would press a focused control.
    if (dash || code.startsWith('Arrow')) event.preventDefault();
  }

  private release(event: KeyboardEvent): void {
    // On a Mac, a key let go while Cmd is held never reports it, so letting
    // go of Cmd counts as letting go of everything.
    if (event.key === 'Meta') this.held.clear();
    else this.held.delete(event.code);
  }
}

/** Input types that take no typed text. */
const UNTYPED_INPUTS = new Set([
  'button',
  'checkbox',
  'color',
  'radio',
  'range',
  'reset',
  'submit',
]);

/**
 * Whether an element takes typed text, so keys pressed in it are meant for
 * it. A picker does not: the debug panel keeps letters from choosing a part
 * by name, so they move the mech instead.
 */
export function takesTyping(target: EventTarget | null): boolean {
  if (target instanceof HTMLInputElement) return !UNTYPED_INPUTS.has(target.type);
  if (target instanceof HTMLTextAreaElement) return true;
  return target instanceof HTMLElement && target.isContentEditable;
}
