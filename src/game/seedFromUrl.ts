import { parseSeed } from '../sim/rng';

/**
 * Reads the run seed from `?seed=` in the page URL. If it is missing or
 * invalid, picks a new one and writes it back into the URL (without
 * reloading), so the address bar always holds a reproducible seed.
 */
export function seedFromUrl(): number {
  const url = new URL(window.location.href);
  const typed = url.searchParams.get('seed');
  const seed = parseSeed(typed) ?? crypto.getRandomValues(new Uint32Array(1))[0];

  if (typed !== String(seed)) {
    url.searchParams.set('seed', String(seed));
    history.replaceState(history.state, '', url);
  }
  return seed;
}
