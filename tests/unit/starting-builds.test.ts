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

  it('say where to go to open one, and never the name of a boss not met', () => {
    const [, light] = startingBuilds(content, {});
    expect(light?.closed).toBe('Opens once you destroy what holds the Upper Yards');
    for (const { closed: how } of startingBuilds(content, {})) {
      for (const { name, rank } of content.enemies.values()) {
        if (rank === 'boss') expect(how ?? '').not.toContain(name);
      }
    }
  });
});
