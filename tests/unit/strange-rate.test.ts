import { describe, expect, it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import { loadBuiltInContent } from '../../src/data/content';
import type { RoomKind } from '../../src/data/schemas';
import { visit } from '../../src/sim/run';
import { createWorld } from '../../src/sim/world';
import { press, win } from './runWorlds';

/**
 * How often a run that goes into every room finds a strange part: about one in
 * two, and from what is worth going out of your way for. Everything here is
 * won by killing it as it comes, so what lies on the floor is what the game
 * itself gives.
 */

/** Every room that can pay one. A plain fight pays none but by an elite that is in it. */
const KINDS: readonly RoomKind[] = ['elite', 'bay', 'boss'];

const content = loadBuiltInContent();
const tuning = defaultTuning();

/** How many a run finds that goes into every such room. */
function foundIn(seed: number): number {
  const world = createWorld({ seed, tuning, content, mode: 'run', invulnerable: true });
  let found = 0;
  content.sectors.forEach((_, sector) => {
    for (const kind of KINDS) {
      for (let nth = 0; visit(world, sector, kind, nth); nth++) {
        if (kind !== 'bay') win(world);
        const { items } = world.floor;
        // A boss leaves its parts only once it has come down.
        for (let i = 0; i < 3600 && kind === 'boss' && items.length === 0; i++) press(world);
        found += items.filter(({ partId }) => content.parts.get(partId)!.strange).length;
      }
    }
  });
  return found;
}

describe('strange parts', () => {
  it('turn up in about one run in two', () => {
    const runs = 120;
    let lucky = 0;
    for (let seed = 1; seed <= runs; seed++) if (foundIn(seed) > 0) lucky += 1;
    expect(lucky / runs).toBeGreaterThan(0.35);
    expect(lucky / runs).toBeLessThan(0.65);
  }, 600_000);
});
