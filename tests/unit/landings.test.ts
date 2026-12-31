import { describe, expect, it } from 'vitest';
import { tuning } from '../../src/config/tuning';
import { loadBuiltInScenes, scenesOf } from '../../src/data/sceneContent';
import { STANCES, type StanceKind } from '../../src/data/sceneSchemas';
import { drawLanding, shownAfter } from '../../src/game/landings';
import { ModelRandom } from '../../src/models/random';

const all = scenesOf(loadBuiltInScenes(), 'landing');
const landings = all.filter(({ first }) => !first);
const FIRST = all.find(({ first }) => first)!.id;
const { keptOut } = tuning.scenes;

/** The landings of so many arrivals in a row. */
function drawn(times: number, stance: StanceKind, seed = 1, kept = keptOut): string[] {
  const random = new ModelRandom(seed);
  let seen: string[] = [];
  return Array.from({ length: times }, () => {
    const { id } = drawLanding(all, seen, stance, kept, () => random.next())!;
    seen = shownAfter(seen, id);
    return id;
  });
}

describe('which landing comes next', () => {
  it('is none of the last few, for legs of every kind', () => {
    for (const stance of ['plain', ...STANCES] as const) {
      const fit = landings.filter(({ unfit }) => stance === 'plain' || !unfit.includes(stance));
      const kept = Math.min(keptOut, fit.length - 2);
      expect(kept).toBeGreaterThanOrEqual(4);
      const ids = drawn(200, stance);
      ids.forEach((id, i) => expect(ids.slice(Math.max(0, i - kept), i)).not.toContain(id));
      expect(new Set(ids).size).toBe(fit.length);
    }
  });

  it('is never one that does not suit the legs', () => {
    // Nothing that stands on many legs or on tracks can roll, or strike a wall with both feet.
    for (const stance of ['four', 'six', 'tracks'] as const) {
      const unfit = landings.filter((it) => it.unfit.includes(stance)).map(({ id }) => id);
      expect(unfit.length, stance).toBeGreaterThan(0);
      for (const id of drawn(100, stance)) expect(unfit).not.toContain(id);
    }
  });

  it('is not the last one, even with nothing asked to be kept out', () => {
    const ids = drawn(200, 'plain', 5, 0);
    ids.forEach((id, i) => expect(id).not.toBe(ids[i - 1]));
  });

  it('differs from one player to the next, and does not run in a fixed order', () => {
    expect(new Set([1, 2, 3, 4, 5, 6].map((seed) => drawn(8, 'plain', seed).join())).size).toBe(6);
    const ids = drawn(80, 'plain');
    const pairs = new Set(ids.slice(1).map((id, i) => `${ids[i]} ${id}`));
    expect(pairs.size).toBeGreaterThan(landings.length * 1.5);
  });

  it('takes no notice of names it does not know, as from an older record', () => {
    const { id } = drawLanding(landings, ['gone', 'gone too', 'burn'], 'plain', 1, () => 0)!;
    expect(id).not.toBe('burn');
    expect(drawLanding([], [], 'plain', 5, () => 0)).toBeNull();
  });

  it('is never the one every run begins with', () => {
    expect(drawn(200, 'plain')).not.toContain(FIRST);
  });

  it('is not one too much like that right after it, and may be later', () => {
    const like = landings.filter((it) => it.like === FIRST).map(({ id }) => id);
    expect(like).toEqual(['hard-drop']);
    const random = new ModelRandom(3);
    const next = (seen: string[]): string[] =>
      Array.from(
        { length: 200 },
        () => drawLanding(all, seen, 'plain', 5, () => random.next())!.id,
      );
    expect(next([FIRST])).not.toContain('hard-drop');
    expect(next([FIRST, 'burn'])).toContain('hard-drop');
  });

  it('keeps each once, where it was last shown', () => {
    expect(shownAfter(['a', 'b', 'c'], 'b')).toEqual(['a', 'c', 'b']);
    expect(shownAfter([], 'a')).toEqual(['a']);
  });
});
