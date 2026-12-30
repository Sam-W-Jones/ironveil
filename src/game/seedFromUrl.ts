import { parseSeed } from '../sim/rng';

/**
 * The run's seed in the page's address, as `?seed=`. The address always holds
 * the seed being played, so any run can be played again or passed on. Beside
 * it, in the browser's history, the page notes the seeds it drew itself. So
 * it can tell one it wrote there before a reload from one that was typed in,
 * or came in a link.
 */

/** Where the page notes a seed it drew. */
interface Noted {
  readonly drawnSeed?: number;
}

const noted = (): Noted => (history.state ?? {}) as Noted;

/**
 * The seed in the address, or a new one if it is missing or invalid, and
 * whether someone asked for it. One of your own runs, which `isOwn` knows,
 * is there because the page put it there: the browser may have kept the
 * address without the note, as a bookmark does.
 */
export function seedFromUrl(isOwn: (seed: number) => boolean): {
  readonly seed: number;
  readonly typed: boolean;
} {
  const seed = parseSeed(new URL(location.href).searchParams.get('seed'));
  if (seed === null) return { seed: newSeed(), typed: false };
  return { seed, typed: noted().drawnSeed !== seed && !isOwn(seed) };
}

export const newSeed = (): number => crypto.getRandomValues(new Uint32Array(1))[0];

/** Puts the seed now being played in the address, without reloading. One that is there already stays as it was asked for. */
export function showSeed(seed: number): void {
  const url = new URL(location.href);
  const text = url.searchParams.get('seed');
  if (text === String(seed)) return;
  url.searchParams.set('seed', String(seed));
  const typed = parseSeed(text) === seed;
  history.replaceState(typed ? history.state : { ...noted(), drawnSeed: seed }, '', url);
}
