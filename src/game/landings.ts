import type { SceneDef, StanceKind } from '../data/sceneSchemas';

/**
 * Which landing comes next, but for the one every run begins with. Those of
 * the last few arrivals are kept out, and the last one always is, so that
 * none comes round again before most of the others have been. So is one too
 * much like the last. `random` gives numbers from 0 to 1.
 */
export function drawLanding(
  landings: readonly SceneDef[],
  /** Those shown so far, the last one last. */
  seen: readonly string[],
  stance: StanceKind,
  keptOut: number,
  random: () => number,
): SceneDef | null {
  const last = seen.at(-1);
  const fit = landings.filter(
    ({ unfit, first, like }) =>
      !first &&
      (like === undefined || like !== last) &&
      (stance === 'plain' || !unfit.includes(stance)),
  );
  const lately = seen.filter((id) => fit.some((landing) => landing.id === id));
  // Two are left to draw from at least, or the order would be the same each time round.
  const out = Math.min(Math.max(1, Math.round(keptOut)), Math.max(0, fit.length - 2));
  const barred = new Set(out > 0 ? lately.slice(-out) : []);
  const open = fit.filter(({ id }) => !barred.has(id));
  return open[Math.min(open.length - 1, Math.floor(random() * open.length))] ?? null;
}

/** What has been shown once `id` has been as well: each is in it once, where it was last shown. */
export const shownAfter = (seen: readonly string[], id: string): string[] => [
  ...seen.filter((each) => each !== id),
  id,
];
