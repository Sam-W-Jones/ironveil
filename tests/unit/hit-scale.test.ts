import { describe, expect, it } from 'vitest';
import { loadBuiltInContent } from '../../src/data/content';
import type { Build } from '../../src/sim/build';
import { spawnBullet } from '../../src/sim/bullets';
import type { DriftSettings } from '../../src/sim/drift';
import type { Enemy } from '../../src/sim/enemies';
import { upgradedId } from '../../src/sim/madeParts';
import type { World } from '../../src/sim/world';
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

/** A room with a row of enemies, for a mech that hits `share` times as hard at any speed. */
function rowFor(parts: Partial<Build>, share: number): { world: World; enemies: Enemy[] } {
  const world = strangeRoom({ ...parts, legs: 'weightless' });
  const legs = world.content.parts.get('weightless')! as { drift: DriftSettings };
  legs.drift = { ...legs.drift, slowShare: share, fastShare: share, ram: null };
  return { world, enemies: [360, 380, 520, 700].map((x) => dummy(world, x, 450)) };
}

const total = (enemies: readonly Enemy[]): number =>
  enemies.reduce((sum, { harm }) => sum + harm, 0);

const aimAt = { x: 380, y: 450 };

/** What an arm does to them in three seconds. It lets go now and then, for an arm that charges, and ends with a dash into them. */
function harmOf(id: string, share: number, back: string | null = null): number {
  const { world, enemies } = rowFor({ leftArm: id, back }, share);
  for (let k = 0; k < 3; k++) {
    hold(world, { fire: true, aimAt }, 52);
    hold(world, { aimAt }, 8);
  }
  hold(world, { fire: true, aimAt, moveX: 1, dash: true }, 20);
  return total(enemies);
}

/** What a whole mech does to them: it fires, lets go, presses Q, takes a hit on whatever that raised, and dashes. */
function harmWith(parts: Partial<Build>, share: number): number {
  const { world, enemies } = rowFor(parts, share);
  for (let k = 0; k < 3; k++) {
    hold(world, { fire: true, aimAt }, 60);
    hold(world, { aimAt, ability: k !== 1 }, 6);
    const { x, y } = world.player;
    // One that is taken in and given back does what the enemy's did, however hard you hit.
    if (k === 0 && parts.head !== 'intake') spawnBullet(world.enemyBullets, x, y, 0, 60, 6);
    hold(world, { aimAt }, 40);
  }
  hold(world, { fire: true, aimAt, moveX: 1, dash: true }, 20);
  // Cooled right down, for what comes of that.
  hold(world, { aimAt }, 200);
  return total(enemies);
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

describe('how hard the mech hits with the rest of it', () => {
  const plain = [...content.parts.values()].filter(({ base }) => !base).map(({ id }) => id);
  const made = [...content.upgrades.values()].map(({ id, part }) => upgradedId(part, id));
  const isRest = (id: string): boolean =>
    ['core', 'head', 'back'].includes(content.parts.get(id)!.slot);
  const tried = [...plain, ...made].filter(isRest);
  /** Between them, a pair of every kind of arm, and every coupling of two arms. */
  const PAIRS = [
    ['autocannon', 'arc-blade'],
    ['autocannon', 'scattergun'],
    ['charge-lance', 'arc-blade'],
    ['beam-cutter', 'beam-cutter'],
    ['missile-pod', 'spotter-drone'],
    ['siege-mortar', 'spotter-drone'],
    ['bulwark-shield', 'pile-driver'],
  ] as const;

  it.each(tried)('counts once for all that %s does with any arms', (id) => {
    const { slot } = content.parts.get(id)!;
    let sum = 0;
    for (const [leftArm, rightArm] of PAIRS) {
      const parts = { [slot]: id, leftArm, rightArm };
      const pair = `${leftArm} and ${rightArm}`;
      const once = harmWith(parts, 1);
      expect(harmWith(parts, 2), pair).toBeCloseTo(2 * once, 5);
      sum += once;
    }
    expect(sum).toBeGreaterThan(0);
  });
});

describe('how hard the mech hits with its legs', () => {
  const legs = [...content.parts.values()]
    .filter(({ slot }) => slot === 'legs')
    .map(({ id }) => id);
  const made = [...content.upgrades.values()]
    .filter(({ part }) => legs.includes(part))
    .map(({ id, part }) => upgradedId(part, id));

  /** What they do by dashing about in a crowd. Legs that drift have a scale of their own, so this one is a core's. */
  const harmBy = (id: string, share: number): number => {
    const core = upgradedId('skirmish-core', 'wager');
    const world = strangeRoom({ core, legs: id, leftArm: 'arc-blade' });
    const { quirk } = world.content.parts.get(core)! as { quirk: { wager: object } };
    quirk.wager = { perMiss: share - 1, most: 1 };
    world.player.frame.misses = 1;
    const enemies = [340, 420, 470].map((x) => dummy(world, x, 450));
    for (const moveX of [1, 1, -1, 1]) {
      hold(world, { fire: true, aimAt, moveX, dash: true }, 30);
      hold(world, { aimAt }, 60);
    }
    expect(world.player.frame.misses).toBe(1);
    return total(enemies);
  };

  // Floor left burning is no blow of the mech's: it burns as hot whoever lit it.
  const lights = upgradedId('hover-legs', 'wake');

  it.each([...legs, ...made].filter((id) => id !== lights))(
    'counts once for all that %s do',
    (id) => {
      const once = harmBy(id, 1);
      expect(once).toBeGreaterThan(0);
      expect(harmBy(id, 2) / once).toBeCloseTo(2, 5);
    },
  );
});
