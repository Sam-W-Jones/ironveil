import { parseSeed } from '../sim/rng';

/**
 * Reads the run seed from `?seed=` in the page URL. If it is missing or
 * invalid, picks a new one and writes it back into the URL (without
 * reloading), so the address bar always holds a reproducible seed.
 */
export function seedFromUrl(): number {
  const typed = new URL(window.location.href).searchParams.get('seed');
  const seed = parseSeed(typed);
  if (seed === null) return newSeed();
  if (typed !== String(seed)) writeSeed(seed);
  return seed;
}

/** Picks a new seed and writes it into the page's address, so that the run can be played again. */
export function newSeed(): number {
  const seed = crypto.getRandomValues(new Uint32Array(1))[0];
  writeSeed(seed);
  return seed;
}

function writeSeed(seed: number): void {
  const url = new URL(window.location.href);
  url.searchParams.set('seed', String(seed));
  history.replaceState(history.state, '', url);
}
