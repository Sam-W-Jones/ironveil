import * as z from 'zod';

/**
 * Which keys do what (plan, Phase 6). Keys are named by their place on the
 * keyboard (KeyboardEvent.code), not the letter they type, so the same four
 * keys walk on every layout: WASD on QWERTY is ZQSD on AZERTY.
 */

/** What a key can be bound to, in the order the settings list them. */
export const ACTIONS = [
  'up',
  'down',
  'left',
  'right',
  'dash',
  'ability',
  'interact',
  'codex',
] as const;
export type Action = (typeof ACTIONS)[number];

export type Bindings = Readonly<Record<Action, string>>;

export const DEFAULT_BINDINGS: Bindings = {
  up: 'KeyW',
  down: 'KeyS',
  left: 'KeyA',
  right: 'KeyD',
  dash: 'Space',
  ability: 'KeyQ',
  interact: 'KeyE',
  codex: 'KeyC',
};

/** The arrow keys always walk as well, whatever else is bound. */
const ARROWS: Partial<Record<Action, string>> = {
  up: 'ArrowUp',
  down: 'ArrowDown',
  left: 'ArrowLeft',
  right: 'ArrowRight',
};

/**
 * Keys nothing may take: those with work of their own, and Ctrl and Alt, since
 * the browser takes a key pressed with one of them. Ctrl+W would close the game.
 */
const TAKEN: ReadonlySet<string> = new Set([
  'Escape',
  'Enter',
  'NumpadEnter',
  'Tab',
  'Backquote',
  'MetaLeft',
  'MetaRight',
  'ControlLeft',
  'ControlRight',
  'AltLeft',
  'AltRight',
  ...Object.values(ARROWS),
]);

/** Whether a key may be bound at all. The digits pick a slot in the refit bay, and F keys are the browser's. */
export const canBind = (code: string): boolean =>
  code !== '' && !TAKEN.has(code) && !/^(Digit|Numpad)[1-6]$|^F\d+$/.test(code);

/** The bindings with `action` on `code`. An action that had that key takes the old one in exchange. */
export function bind(bindings: Bindings, action: Action, code: string): Bindings {
  if (!canBind(code)) return bindings;
  const next = { ...bindings };
  for (const other of ACTIONS) if (next[other] === code) next[other] = bindings[action];
  next[action] = code;
  return next;
}

/** Whether `code` does `action`. */
export const isBound = (bindings: Bindings, action: Action, code: string): boolean =>
  bindings[action] === code || ARROWS[action] === code;

/** Any that are missing, may not be used or are used twice put every key back as it was. */
export const BindingsSchema = z
  .record(z.enum(ACTIONS), z.string())
  .refine((keys) => Object.values(keys).every(canBind))
  .refine((keys) => new Set(Object.values(keys)).size === ACTIONS.length)
  .catch({ ...DEFAULT_BINDINGS });

const NAMES: Readonly<Record<string, string>> = {
  Space: 'Space',
  ShiftLeft: 'Left Shift',
  ShiftRight: 'Right Shift',
  CapsLock: 'Caps Lock',
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Semicolon: ';',
  Quote: "'",
  Backslash: '\\',
  IntlBackslash: '\\',
  Comma: ',',
  Period: '.',
  Slash: '/',
};

/** The browser's own map from places to letters, where it has one. */
export type KeyLayout = ReadonlyMap<string, string>;

/** What a key is called on screen: the letter it types on this keyboard if known, or on QWERTY. */
export function keyName(code: string, layout?: KeyLayout | null): string {
  const typed = layout?.get(code);
  if (typed?.trim()) return typed.toUpperCase();
  const known = NAMES[code];
  if (known) return known;
  const plain = /^(?:Key|Digit)(.)$/.exec(code);
  if (plain?.[1]) return plain[1];
  return code.replace(/([a-z])([A-Z0-9])/g, '$1 $2');
}
