import { describe, expect, it } from 'vitest';
import { loadBuiltInContent } from '../../src/data/content';
import type { PartDef } from '../../src/data/schemas';
import { putPart } from '../../src/sim/build';
import { STREAM, streamRng } from '../../src/sim/rng';
import { layOffers } from '../../src/sim/salvageBay';
import { goesWithAny, worksWith } from '../../src/sim/together';
import { makeRun } from './runWorlds';

/** What goes together, and the lean of what a run offers toward it (Phase 12). */

const content = loadBuiltInContent();
const part = (id: string): PartDef => content.parts.get(id)!;
const goes = (id: string, ...worn: string[]): boolean =>
  goesWithAny(part(id), worn.map(part), content);

describe('what goes together', () => {
  it('is a head or a back part and the arms of its kind, and the two halves of a coupling', () => {
    expect(goes('missile-rack', 'missile-pod')).toBe(true);
    expect(goes('missile-pod', 'missile-rack')).toBe(true);
    expect(goes('missile-rack', 'autocannon', 'charge-lance')).toBe(false);
    expect(goes('arc-blade', 'charge-lance')).toBe(true);
    expect(goes('vector-jets', 'echo-carbine')).toBe(true);
    expect(goes('pulse', 'autocannon')).toBe(false);
  });

  it('is two guns for a feed', () => {
    const [feed, gun, other] = ['cross-feed', 'autocannon', 'scattergun'].map(part) as [
      PartDef,
      PartDef,
      PartDef,
    ];
    expect(worksWith(feed, gun, [gun])).toBe(false);
    expect(worksWith(feed, gun, [gun, other])).toBe(true);
  });

  it('is no near sight with an arm that would carry you, but for one that has others follow it', () => {
    expect(goes('near-sight', 'shock-maul')).toBe(true);
    for (const id of ['rip-saw', 'grapple']) {
      expect(goes('near-sight', id), id).toBe(false);
      expect(goes(id, 'near-sight'), id).toBe(false);
      expect(goes('near-sight^followup', id), id).toBe(true);
      expect(goes('rush-pack', id), id).toBe(true);
    }
  });
});

describe('the lean', () => {
  const { world, run } = makeRun(1);
  putPart(world.player.build, 'leftArm', 'missile-pod');

  /** Of the offers in a few hundred salvage bays, the share that go with a missile pod, and how many each had. */
  function share(lean: number): { share: number; counts: number[] } {
    world.tuning.together.lean = lean;
    let [all, with_] = [0, 0];
    const counts: number[] = [];
    for (let seed = 1; seed <= 300; seed++) {
      const rng = streamRng(seed, STREAM.offers, 0);
      const spot = () => ({ x: 0, y: 0 });
      world.floor.items.length = 0;
      layOffers(world, { ...run, seed }, { source: 'bay', rng, places: 3, spot, sure: true });
      for (const { partId } of world.floor.items) {
        all += 1;
        if (goes(partId.split('+')[0]!, 'missile-pod')) with_ += 1;
      }
      counts.push(world.floor.items.length);
    }
    return { share: with_ / all, counts };
  }

  it('brings more of what goes with your build, on one stand of the three', () => {
    const none = share(1);
    const some = share(2);
    const much = share(1000);
    expect(some.share).toBeGreaterThan(none.share);
    expect(much.share).toBeGreaterThan(some.share);
    // One place in three leans, so most of what is offered never does.
    expect(much.share).toBeLessThan(0.55);
    expect(new Set([...none.counts, ...some.counts, ...much.counts])).toEqual(new Set([3]));
  });
});
