import { describe, expect, it } from 'vitest';
import { loadBuiltInContent } from '../../src/data/content';
import { startingBuilds } from '../../src/menu/startingBuilds';

const content = loadBuiltInContent();
const closed = (destroyed: Record<string, number>) =>
  startingBuilds(content, destroyed)
    .filter((build) => build.closed !== null)
    .map(({ id }) => id);

describe('the builds to start with', () => {
  it('are open by the bosses destroyed, and one is open from the first run', () => {
    expect(startingBuilds(content, {}).length).toBe(3);
    expect(closed({})).toEqual(['light', 'heavy']);
    expect(closed({ gatekeeper: 1 })).toEqual(['heavy']);
    expect(closed({ gatekeeper: 1, loom: 3 })).toEqual([]);
  });

  it('say which boss to beat to open one, without the name of one you may not have met', () => {
    const [, light, heavy] = startingBuilds(content, {});
    expect(light?.closed).toBe('Beat the first boss to unlock');
    expect(heavy?.closed).toBe('Beat the second boss to unlock');
    expect(startingBuilds(content, { gatekeeper: 1 })[1]?.closed).toBeNull();
  });

  it('are opened by either boss of a sector', () => {
    const [first, ...rest] = content.sectors;
    const bosses = [...first!.bosses, { encounterId: 'paragon', roomId: 'low-walls' }];
    const both = { ...content, sectors: [{ ...first!, bosses }, ...rest] };
    for (const boss of ['gatekeeper', 'paragon']) {
      expect(startingBuilds(both, { [boss]: 1 })[1]?.closed, boss).toBeNull();
    }
  });
});
