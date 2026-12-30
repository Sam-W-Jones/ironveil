import { SLOT_NAMES, type SlotName } from '../sim/build';
import type { PlayerInput } from '../sim/player';
import { isBound, type Bindings } from './bindings';
import type { PadFrame } from './gamepad';

/** What the keys and a controller ask of the refit bay. */

/** The refit keys pressed since the game last asked: see PlayerInput. */
export type RefitKeys = Pick<
  PlayerInput,
  | 'interact'
  | 'pickSlot'
  | 'slotStep'
  | 'browse'
  | 'confirm'
  | 'remove'
  | 'strip'
  | 'upgrade'
  | 'leave'
>;

/** None of them. */
export const NO_REFIT_KEYS: RefitKeys = {
  interact: false,
  pickSlot: null,
  slotStep: 0,
  browse: 0,
  confirm: false,
  remove: false,
  strip: false,
  upgrade: null,
  leave: false,
};

/** Equips the part the refit bay shows. */
const CONFIRM_KEYS: ReadonlySet<string> = new Set(['Enter', 'NumpadEnter']);
/** Takes out the part fitted in the picked slot, by position: X on a QWERTY keyboard. */
const REMOVE_KEYS: readonly string[] = ['KeyX', 'Delete'];
/** Strips the part the bay shows: Z on a QWERTY keyboard, beside X. */
const STRIP_KEYS: readonly string[] = ['KeyZ', 'Backspace'];
/** Make its first upgrade and its second: R and T on a QWERTY keyboard. */
const UPGRADE_KEYS: readonly (readonly string[])[] = [
  ['KeyR', 'BracketLeft'],
  ['KeyT', 'BracketRight'],
];

/** The first of these keys that you gave no other work, to name in a prompt. The last always does its own. */
const freeOf = (codes: readonly string[], keys: Bindings): string => {
  const taken: readonly string[] = Object.values(keys);
  return codes.find((code) => !taken.includes(code)) ?? codes[codes.length - 1]!;
};
/** What the bay calls the keys that take a part off, strip one and upgrade one. */
export const worksKeys = (keys: Bindings) => ({
  remove: freeOf(REMOVE_KEYS, keys),
  strip: freeOf(STRIP_KEYS, keys),
  upgrade: UPGRADE_KEYS.map((codes) => freeOf(codes, keys)),
});
/** The keys that press a button which has the keyboard's focus. */
export const PRESSES: ReadonlySet<string> = new Set([...CONFIRM_KEYS, 'Space']);

/** Keys 1 to 6, on the top row or the number pad, pick a slot in the refit bay, in slot order. */
const SLOT_KEYS: ReadonlyMap<string, SlotName> = new Map(
  SLOT_NAMES.flatMap((slot, i) => [
    [`Digit${i + 1}`, slot],
    [`Numpad${i + 1}`, slot],
  ]),
);

/** What a key press asks of the refit bay, or null for nothing. A key you bound does its own work first. */
export function refitKeysFor(code: string, keys: Bindings): Partial<RefitKeys> | null {
  if (isBound(keys, 'interact', code)) return { interact: true };
  // The movement keys walk the bay's lists, since the mech stands still in it.
  if (isBound(keys, 'left', code)) return { browse: -1 };
  if (isBound(keys, 'right', code)) return { browse: 1 };
  if (isBound(keys, 'up', code)) return { slotStep: -1 };
  if (isBound(keys, 'down', code)) return { slotStep: 1 };
  if (code === 'Escape') return { leave: true };
  if (CONFIRM_KEYS.has(code)) return { confirm: true };
  // These do their work here unless you gave them other work.
  if (!Object.values(keys).includes(code)) {
    if (REMOVE_KEYS.includes(code)) return { remove: true };
    if (STRIP_KEYS.includes(code)) return { strip: true };
    const upgrade = UPGRADE_KEYS.findIndex((codes) => codes.includes(code));
    if (upgrade >= 0) return { upgrade };
  }
  const slot = SLOT_KEYS.get(code);
  return slot ? { pickSlot: slot } : null;
}

/** What a frame of a controller asks of the open bay. */
export function refitKeysOf({ pressed, step }: PadFrame): Partial<RefitKeys> {
  return {
    ...(pressed.has('south') && { confirm: true }),
    ...(pressed.has('east') && { leave: true }),
    ...(pressed.has('west') && { interact: true }),
    ...(pressed.has('north') && { remove: true }),
    ...(pressed.has('leftTrigger') && { strip: true }),
    ...(pressed.has('leftBumper') && { upgrade: 0 }),
    ...(pressed.has('rightBumper') && { upgrade: 1 }),
    // Along one of the two at a time, so that a stick held at a slant does not wander.
    ...(step.y !== 0 ? { slotStep: step.y } : step.x !== 0 && { browse: step.x }),
  };
}
