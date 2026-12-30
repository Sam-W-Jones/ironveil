import type { KeyLayout } from './bindings';

/** The part of the browser's Keyboard API that is used. Only some browsers have it. */
interface KeyboardApi {
  getLayoutMap?(): Promise<KeyLayout>;
}

let known: KeyLayout | null = null;

/** The keyboard's map from places to letters, or null where the browser does not tell. */
export const keyLayout = (): KeyLayout | null => known;

/** Asks for the map. Call it once, as the game starts. */
export async function readKeyLayout(): Promise<void> {
  const { keyboard } = navigator as { keyboard?: KeyboardApi };
  try {
    known = (await keyboard?.getLayoutMap?.()) ?? null;
  } catch {
    // Refused, as in a frame of another page: the names are QWERTY's then.
  }
}
