import { describe, expect, it } from 'vitest';
import { loadBuiltInContent } from '../../src/data/content';
import type { DriftSettings } from '../../src/sim/drift';
import { upgradedId } from '../../src/sim/madeParts';
import { dummy, hold, strangeRoom } from './strangeFit';

/**
 * How hard the mech hits is applied once to everything its arms do: never left
 * out, which a builder of a new arm would not notice, and never twice.
 */

const content = loadBuiltInContent();
const arms = [...content.parts.values()].filter(({ slot }) => slot === 'arm').map(({ id }) => id);
const upgraded = [...content.upgrades.values()]
  .filter(({ part }) => content.parts.get(part)!.slot === 'arm')
  .map(({ id, part }) => upgradedId(part, id));

/** What an arm does to a row of enemies in three seconds, for a mech that hits `share` times as hard at any speed. It lets go now and then, for an arm that charges, and ends with a dash into them. */
function harmOf(id: string, share: number, back: string | null = null): number {
  const world = strangeRoom({ leftArm: id, legs: 'weightless', back });
  const legs = world.content.parts.get('weightless')! as { drift: DriftSettings };
  legs.drift = { ...legs.drift, slowShare: share, fastShare: share, ram: null };
  const enemies = [360, 380, 520, 700].map((x) => dummy(world, x, 450));
  const aimAt = { x: 380, y: 450 };
  for (let k = 0; k < 3; k++) {
    hold(world, { fire: true, aimAt }, 52);
    hold(world, { aimAt }, 8);
  }
  hold(world, { fire: true, aimAt, moveX: 1, dash: true }, 20);
  return enemies.reduce((sum, { harm }) => sum + harm, 0);
}

/** These stop bullets, and do nothing to an enemy by their own force. */
const HARMLESS = ['bulwark-shield', upgradedId('bulwark-shield', 'mirrorface')];

describe('how hard the mech hits', () => {
  it.each([...arms, ...upgraded])('counts once for %s, across the room with it too', (id) => {
    const once = harmOf(id, 1);
    if (HARMLESS.includes(id)) return expect(once).toBe(0);
    expect(once).toBeGreaterThan(0);
    expect(harmOf(id, 2) / once).toBeCloseTo(2, 5);
    const both = harmOf(id, 1, 'opposite-number');
    expect(harmOf(id, 2, 'opposite-number') / both).toBeCloseTo(2, 5);
  });
});
