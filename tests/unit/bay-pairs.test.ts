import { describe, expect, it } from 'vitest';
import { bayModel } from '../../src/bay/bayInfo';
import type { BayPairs } from '../../src/bay/pairsInfo';
import { codexList, codexPage } from '../../src/codex/codexModel';
import { loadBuiltInContent } from '../../src/data/content';
import type { Build } from '../../src/sim/build';
import { dropPart } from '../../src/sim/salvage';
import type { World } from '../../src/sim/world';
import { press } from './runWorlds';
import { fitted } from './shootingRange';

/** What the bay and the codex say of parts that go together (Phase 12). */

const EMPTY = { leftArm: null, rightArm: null, head: null, back: null };

/** The bay open on a part from the floor, on a mech that wears these. */
function openOn(part: string, worn: Partial<Build>): World {
  const world = fitted({ ...EMPTY, ...worn });
  dropPart(world.floor, part, world.player, false, world.tuning.salvage);
  press(world, { interact: true });
  return world;
}

const pairs = (world: World, known: string[] = []): BayPairs =>
  bayModel(world, world.content, new Set(known))!.pairs;

describe('the bay on parts that go together', () => {
  it('names what the part shown works with of what you wear', () => {
    const rack = openOn('missile-rack', { leftArm: 'missile-pod', rightArm: 'autocannon' });
    expect(pairs(rack).works).toBe('Works with your Missile pod.');
    const both = openOn('pyrometer', { leftArm: 'autocannon', rightArm: 'arc-blade' });
    expect(pairs(both).works).toBe('Works with your Autocannon and Arc blade.');
    // And the other way about.
    const pod = openOn('missile-pod', { back: 'missile-rack', head: 'fire-director' });
    expect(pairs(pod).works).toBe('Works with your Fire director and Missile rack.');
  });

  it('says what it does alone where you wear nothing for it', () => {
    const rack = openOn('missile-rack', { leftArm: 'autocannon' });
    expect(pairs(rack).works).toMatch(/^With no missile arm/);
    // A feed needs two guns.
    expect(pairs(openOn('cross-feed', { leftArm: 'autocannon' })).works).toMatch(/single gun/);
    const two = { leftArm: 'autocannon', rightArm: 'scattergun' };
    expect(pairs(openOn('cross-feed', two)).works).toBe(
      'Works with your Autocannon and Scattergun.',
    );
    expect(pairs(openOn('pulse', { leftArm: 'autocannon' })).works).toBe('');
  });

  it('keeps a coupling to itself until it is made, then names it, and joins the two', () => {
    const world = openOn('arc-blade', { rightArm: 'charge-lance' });
    expect(pairs(world)).toEqual({ works: '', held: [], joins: [] });
    press(world, { confirm: true });
    const { held, joins } = pairs(world);
    expect(held).toMatchObject([{ name: 'Long edge', found: true }]);
    expect(held[0]!.line).toContain('wave');
    expect(joins).toEqual([{ slots: ['rightArm', 'leftArm'], coupling: true }]);
    // Noted at once, so a visit that ends in another part has still found it.
    expect(world.tally.couplingsOf).toEqual({ longedge: 1 });
    expect(pairs(world, ['longedge']).held).toMatchObject([{ found: false }]);
  });

  it('tells of one you have made before, while you hold its other half', () => {
    const world = openOn('arc-blade', { rightArm: 'charge-lance' });
    expect(pairs(world, ['longedge']).works).toBe('Makes Long edge with your Charge lance.');
  });

  it('joins a head or a back part to every arm it works with, while both work', () => {
    const world = openOn('scanner', {
      ...{ leftArm: 'missile-pod', rightArm: 'autocannon', back: 'missile-rack' },
    });
    const join = [{ slots: ['back', 'leftArm'], coupling: false }];
    expect(pairs(world).joins).toEqual(join);
    world.player.armour.offline.leftArm = true;
    expect(pairs(world).joins).toEqual([]);
  });
});

describe('the codex on couplings', () => {
  const content = loadBuiltInContent();
  const counts = { parts: { 'arc-blade': 1, 'bulwark-shield': 1 }, enemies: {} };
  const list = codexList('parts', content, counts);
  const of = (id: string, found: Record<string, number>) =>
    codexPage(list, id, content, counts, found).couplings;

  it('has those you have found on the pages of their parts, and says nothing of others', () => {
    expect(of('arc-blade', {})).toEqual([]);
    expect(of('arc-blade', { longedge: 2 })).toMatchObject([{ label: 'Long edge' }]);
    expect(of('arc-blade', { longedge: 2 })[0]!.text).toMatch(/^With the Charge lance\. /);
    // One for a whole kind of arm is on the page of each.
    expect(of('arc-blade', { discus: 1 })[0]!.text).toMatch(/^With the Bulwark shield\. /);
    expect(of('bulwark-shield', { discus: 1 })[0]!.text).toMatch(/^With any melee arm\. /);
    expect(of('scattergun', { longedge: 1 })).toEqual([]);
  });
});
