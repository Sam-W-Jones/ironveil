import type Phaser from 'phaser';
import { SLOT_NAMES, type SlotName } from '../sim/build';

/**
 * Movement keys by their position on the keyboard (KeyboardEvent.code), not
 * the letter they type, so the same four keys work on every layout: WASD on
 * QWERTY is ZQSD on AZERTY.
 */
const MOVE_KEYS = {
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  up: ['KeyW', 'ArrowUp'],
  down: ['KeyS', 'ArrowDown'],
} as const;

/** The dash key, by position like the movement keys. */
const DASH_KEY = 'Space';
/** The back part's ability, by position: Q on a QWERTY keyboard. */
const ABILITY_KEY = 'KeyQ';
/** Picks up the part you stand on, by position: E on a QWERTY keyboard. */
const INTERACT_KEY = 'KeyE';
/** Closes the refit screen. */
const LEAVE_KEY = 'Escape';
/** Fits the part in the slot picked on the refit screen. */
const CONFIRM_KEYS: ReadonlySet<string> = new Set(['Enter', 'NumpadEnter']);

/** Keys 1 to 6, on the top row or the number pad, pick a slot on the refit screen, in slot order. */
const SLOT_KEYS: ReadonlyMap<string, SlotName> = new Map(
  SLOT_NAMES.flatMap((slot, i) => [
    [`Digit${i + 1}`, slot],
    [`Numpad${i + 1}`, slot],
  ]),
);

/** The refit keys pressed since the game last asked: see PlayerInput. */
export interface RefitKeys {
  readonly interact: boolean;
  readonly pickSlot: SlotName | null;
  readonly confirm: boolean;
  readonly leave: boolean;
}
/** MouseEvent.button for the left button, which fires. */
const LEFT_BUTTON = 0;
/** MouseEvent.button for the right button, which also dashes. */
const RIGHT_BUTTON = 2;

export interface Vec {
  readonly x: number;
  readonly y: number;
}

/** Movement from the keys held: -1, 0 or 1 on each axis. Opposite keys cancel out. */
export function moveFromKeys(held: ReadonlySet<string>): Vec {
  const any = (codes: readonly string[]): number => Number(codes.some((code) => held.has(code)));
  return {
    x: any(MOVE_KEYS.right) - any(MOVE_KEYS.left),
    y: any(MOVE_KEYS.down) - any(MOVE_KEYS.up),
  };
}

/**
 * The keyboard and pointer, read from the page rather than through Phaser.
 * Phaser reads keys by the letter they type, which moves WASD around on other
 * layouts, and follows the pointer only while it is over the canvas. Aim
 * should keep tracking when the pointer leaves the game area.
 *
 * The listeners sit on the window, as Phaser's do, so the debug panel's
 * guards (src/ui/panelInput.ts) keep its keys from these as well. Mouse
 * buttons count only over the game area, never over the panel.
 */
export class Controls {
  private readonly held = new Set<string>();
  /** The pointer's last position on the page, or null before it first moves. */
  private pointer: { pageX: number; pageY: number } | null = null;
  /** Whether the dash was pressed since the game last asked. */
  private dashPressed = false;
  /** Whether the ability key was pressed since the game last asked. */
  private abilityPressed = false;
  /** The refit keys pressed since the game last asked. The last slot key pressed wins. */
  private interactPressed = false;
  private slotPressed: SlotName | null = null;
  private confirmPressed = false;
  private leavePressed = false;
  /** Whether the left button is down, after being pressed over the game area. */
  private fireHeld = false;
  /** Whether the left button was pressed over the game area since the game last asked. */
  private firePressed = false;
  private readonly abort = new AbortController();

  /** `gameArea` is the element holding the canvas. */
  constructor(gameArea: HTMLElement) {
    const options = { signal: this.abort.signal };
    window.addEventListener('keydown', (event) => this.press(event), options);
    window.addEventListener('keyup', (event) => this.release(event), options);
    // A key let go while the window is in the background never reports it.
    window.addEventListener(
      'blur',
      () => {
        this.held.clear();
        this.dashPressed = false;
        this.abilityPressed = false;
        this.interactPressed = false;
        this.slotPressed = null;
        this.confirmPressed = false;
        this.leavePressed = false;
        this.fireHeld = false;
        this.firePressed = false;
      },
      options,
    );
    // A press can arrive without a move before it, for example from a touch.
    const track = (event: PointerEvent): void => {
      this.pointer = { pageX: event.pageX, pageY: event.pageY };
      // In case the left button was let go where the page could not see it.
      if ((event.buttons & 1) === 0) this.fireHeld = false;
    };
    window.addEventListener('pointermove', track, options);
    window.addEventListener('pointerdown', track, options);
    // mousedown, not pointerdown, which skips a button pressed while another
    // is held.
    const button = (event: MouseEvent): void => {
      if (event.button === RIGHT_BUTTON) this.dashPressed = true;
      if (event.button === LEFT_BUTTON) {
        this.fireHeld = true;
        this.firePressed = true;
      }
    };
    gameArea.addEventListener('mousedown', button, options);
    // Letting go anywhere stops firing, even over the debug panel.
    window.addEventListener(
      'mouseup',
      (event) => {
        if (event.button === LEFT_BUTTON) this.fireHeld = false;
      },
      options,
    );
    // The right button dashes, so it must not open the browser's menu.
    gameArea.addEventListener('contextmenu', (event) => event.preventDefault(), options);
  }

  move(): Vec {
    return moveFromKeys(this.held);
  }

  /**
   * Whether the dash was pressed since this was last asked, and forgets the
   * press. A press and release between two frames still counts.
   */
  takeDash(): boolean {
    const pressed = this.dashPressed;
    this.dashPressed = false;
    return pressed;
  }

  /** Whether the ability key was pressed since this was last asked, and forgets the press. */
  takeAbility(): boolean {
    const pressed = this.abilityPressed;
    this.abilityPressed = false;
    return pressed;
  }

  /** The refit keys pressed since this was last asked, and forgets them. */
  takeRefit(): RefitKeys {
    const keys = {
      interact: this.interactPressed,
      pickSlot: this.slotPressed,
      confirm: this.confirmPressed,
      leave: this.leavePressed,
    };
    this.interactPressed = false;
    this.slotPressed = null;
    this.confirmPressed = false;
    this.leavePressed = false;
    return keys;
  }

  /** Picks a slot on the refit screen, as its number key would: for a click on the slot. */
  pickSlot(slot: SlotName): void {
    this.slotPressed = slot;
  }

  /**
   * Whether the gun should fire: the left button is held, or was clicked
   * since this was last asked. Forgets the click, so a click too quick for
   * any frame to see still fires once.
   */
  takeFire(): boolean {
    const fire = this.fireHeld || this.firePressed;
    this.firePressed = false;
    return fire;
  }

  /** Whether the left button is held, without taking a click. */
  holdingFire(): boolean {
    return this.fireHeld;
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
    // Keys typed into a box are meant for the box.
    if (takesTyping(event.target)) return;
    this.held.add(event.code);
    // Holding the dash key dashes once, not again with every key repeat.
    if (event.code === DASH_KEY && !event.repeat) this.dashPressed = true;
    if (event.code === ABILITY_KEY && !event.repeat) this.abilityPressed = true;
    if (!event.repeat) {
      if (event.code === INTERACT_KEY) this.interactPressed = true;
      if (event.code === LEAVE_KEY) this.leavePressed = true;
      if (CONFIRM_KEYS.has(event.code)) this.confirmPressed = true;
      this.slotPressed = SLOT_KEYS.get(event.code) ?? this.slotPressed;
    }
    // These keys would also scroll the page or the debug panel, and Space
    // would press a focused control.
    if (event.code === DASH_KEY || event.code.startsWith('Arrow')) event.preventDefault();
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
function takesTyping(target: EventTarget | null): boolean {
  if (target instanceof HTMLInputElement) return !UNTYPED_INPUTS.has(target.type);
  if (target instanceof HTMLTextAreaElement) return true;
  return target instanceof HTMLElement && target.isContentEditable;
}
