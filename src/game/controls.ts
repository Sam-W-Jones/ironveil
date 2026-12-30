import type Phaser from 'phaser';
import { SLOT_NAMES, type SlotName } from '../sim/build';
import type { PlayerInput } from '../sim/player';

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
/** Opens the codex between fights, by position: C on a QWERTY keyboard. */
export const CODEX_KEY = 'KeyC';
/** Closes the refit bay. */
const LEAVE_KEY = 'Escape';
/** Equips the part the refit bay shows. */
const CONFIRM_KEYS: ReadonlySet<string> = new Set(['Enter', 'NumpadEnter']);
/** Takes out the part fitted in the picked slot, by position: X on a QWERTY keyboard. */
const REMOVE_KEYS: ReadonlySet<string> = new Set(['KeyX', 'Delete']);

/** Keys 1 to 6, on the top row or the number pad, pick a slot in the refit bay, in slot order. */
const SLOT_KEYS: ReadonlyMap<string, SlotName> = new Map(
  SLOT_NAMES.flatMap((slot, i) => [
    [`Digit${i + 1}`, slot],
    [`Numpad${i + 1}`, slot],
  ]),
);

/** The keys that press a button which has the keyboard's focus. */
const PRESSES: ReadonlySet<string> = new Set([...CONFIRM_KEYS, 'Space']);

/** The refit keys pressed since the game last asked: see PlayerInput. */
export type RefitKeys = Pick<
  PlayerInput,
  'interact' | 'pickSlot' | 'slotStep' | 'browse' | 'confirm' | 'remove' | 'leave'
>;

/** None of them. */
const NO_REFIT_KEYS: RefitKeys = {
  interact: false,
  pickSlot: null,
  slotStep: 0,
  browse: 0,
  confirm: false,
  remove: false,
  leave: false,
};

/** What a key press asks of the refit bay, or null for nothing. */
function refitKeysFor(code: string): Partial<RefitKeys> | null {
  if (code === INTERACT_KEY) return { interact: true };
  if (code === LEAVE_KEY) return { leave: true };
  if (CONFIRM_KEYS.has(code)) return { confirm: true };
  if (REMOVE_KEYS.has(code)) return { remove: true };
  const slot = SLOT_KEYS.get(code);
  if (slot) return { pickSlot: slot };
  // The movement keys walk the bay's lists, since the mech stands still in it.
  const { x, y } = moveFromKeys(new Set([code]));
  if (x !== 0) return { browse: x };
  return y !== 0 ? { slotStep: y } : null;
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
  /** Whether the codex key was pressed since the game last asked. */
  private codexPressed = false;
  /** While a screen over the game takes the keys, no press reaches the game. */
  private resting = false;
  /** The refit keys pressed since the game last asked. Of two that ask for the same thing, the last wins. */
  private refitKeys = NO_REFIT_KEYS;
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
        this.fireHeld = false;
        this.forget();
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

  /** Drops every press the game has not taken yet. Keys still held stay held. */
  forget(): void {
    this.dashPressed = false;
    this.abilityPressed = false;
    this.codexPressed = false;
    this.refitKeys = NO_REFIT_KEYS;
    this.firePressed = false;
  }

  /** Stops taking presses while a screen lies over the game, or starts again with none waiting. */
  rest(on: boolean): void {
    this.resting = on;
    this.forget();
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

  /** Whether the codex key was pressed since this was last asked, and forgets the press. */
  takeCodex(): boolean {
    const pressed = this.codexPressed;
    this.codexPressed = false;
    return pressed;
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
    if (this.resting) return;
    // Keys typed into a box are meant for the box.
    if (takesTyping(event.target)) return;
    // Enter and Space on a button of the bay's, reached by Tab, press that button.
    if (event.target instanceof HTMLButtonElement && PRESSES.has(event.code)) return;
    this.held.add(event.code);
    // Holding the dash key dashes once, not again with every key repeat.
    if (event.code === DASH_KEY && !event.repeat) this.dashPressed = true;
    if (event.code === ABILITY_KEY && !event.repeat) this.abilityPressed = true;
    if (event.code === CODEX_KEY && !event.repeat) this.codexPressed = true;
    const refit = event.repeat ? null : refitKeysFor(event.code);
    if (refit) this.askRefit(refit);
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
