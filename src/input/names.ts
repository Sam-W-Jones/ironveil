import { keyName, type Bindings, type KeyLayout } from './bindings';
import { PAD_NAMES } from './gamepad';
import { worksKeys } from './refitKeys';

/** What you play with: whichever you touched last. */
export type Device = 'keys' | 'pad';

/** What to call each thing a prompt may ask you to press, on the device in hand. */
export interface InputNames {
  readonly walk: string;
  readonly fire: string;
  readonly dash: string;
  readonly ability: string;
  readonly interact: string;
  readonly back: string;
  /** Moves about in a screen's lists. */
  readonly move: string;
  /** In the refit bay: what walks its lists, fits a part and takes one off. */
  readonly browse: string;
  readonly confirm: string;
  readonly remove: string;
  /** In the refit bay: what strips a part, and what makes each of its upgrades. */
  readonly strip: string;
  readonly upgrade: readonly string[];
}

const PAD: InputNames = {
  walk: 'Left stick',
  fire: PAD_NAMES.rightTrigger,
  dash: PAD_NAMES.south,
  ability: PAD_NAMES.leftBumper,
  interact: PAD_NAMES.west,
  back: PAD_NAMES.east,
  move: 'Left stick or cross',
  browse: 'Left stick or cross',
  confirm: PAD_NAMES.south,
  remove: PAD_NAMES.north,
  strip: PAD_NAMES.leftTrigger,
  upgrade: [PAD_NAMES.leftBumper, PAD_NAMES.rightBumper],
};

export function inputNames(device: Device, keys: Bindings, layout?: KeyLayout | null): InputNames {
  if (device === 'pad') return PAD;
  const name = (code: string): string => keyName(code, layout);
  const works = worksKeys(keys);
  const four = [keys.up, keys.left, keys.down, keys.right].map(name);
  // Four letters read as one word, as everyone writes WASD.
  const walk = four.join(four.every((key) => key.length === 1) ? '' : ', ');
  return {
    walk,
    fire: 'Left mouse button',
    dash: name(keys.dash),
    ability: name(keys.ability),
    interact: name(keys.interact),
    back: 'Esc',
    move: 'Arrows',
    browse: `Arrows or ${walk}`,
    confirm: 'Enter',
    remove: name(works.remove),
    strip: name(works.strip),
    upgrade: works.upgrade.map(name),
  };
}

/** The line at the foot of the refit bay. */
export const bayHint = (
  { browse, confirm, remove, back }: InputNames,
  /** Whether the part shown can be taken off. */
  removes: boolean,
): string =>
  `${browse} to browse. ${confirm} fits, ${removes ? `${remove} removes, ` : ''}${back} closes.`;
