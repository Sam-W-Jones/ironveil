/**
 * What does not end a launch or a cutscene, though any press may: one that was
 * meant for the browser, the system or the window, and not for the game.
 */

/** By their codes, or by what they are called where a browser gives no code for them. */
const NOT_FOR_THE_GAME = new RegExp(
  '^(' +
    [
      'F\\d+',
      // The keys for the sound, the player, the browser and other programs.
      '(Audio|Volume|Media|Browser|Launch)\\w*',
      '\\w*Lock',
      // Those that only change what other keys mean.
      '(Shift|Control|Alt|Meta|OS)(Left|Right)?',
      'PrintScreen|ContextMenu|Power|Sleep|WakeUp|Eject|Fn',
    ].join('|') +
    ')$',
);

/** Whether a key may end one. With Ctrl, Alt or Cmd it is a shortcut of the browser's. */
export const maySkip = ({ code, key, ctrlKey, altKey, metaKey }: KeyboardEvent): boolean =>
  !(ctrlKey || altKey || metaKey || NOT_FOR_THE_GAME.test(code) || NOT_FOR_THE_GAME.test(key));

/** Said while one plays, until the player has seen or skipped one. */
export const SKIP_HINT = 'Any key or button skips';

/** How long after the window comes to the front a press may be the one that brought it there, in ms. */
const RETURN_MS = 250;

/** Knows the click that only brings the window back to the front. */
export class WindowReturn {
  private at = -Infinity;

  constructor(signal?: AbortSignal) {
    // Captured, it would hear of every button that takes the focus as well.
    window.addEventListener('focus', () => (this.at = performance.now()), { signal });
  }

  /** Whether a press now may be that click. */
  get isNow(): boolean {
    return performance.now() - this.at <= RETURN_MS;
  }
}
