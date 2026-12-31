import { describe, expect, it } from 'vitest';
import { loadBuiltInContent } from '../../src/data/content';
import type { Build } from '../../src/sim/build';
import { upgradedId } from '../../src/sim/madeParts';
import { statsOf, type World } from '../../src/sim/world';
import { dummy, hold, strangeRoom } from './strangeFit';

/**
 * Parts of different builders that fire a volley again: legs that fire behind
 * you too, a mech across the room, and a core that makes a volley three. Every
 * gun has to go through all of them, drones and painted missiles with the rest.
 */

const content = loadBuiltInContent();
const guns = [
  ...[...content.parts.values()].flatMap((part) =>
    part.slot === 'arm' && part.patternId !== undefined ? [part.id] : [],
  ),
  ...[...content.upgrades.values()].flatMap(({ id, part }) => {
    const under = content.parts.get(part)!;
    return under.slot === 'arm' && under.patternId !== undefined ? [upgradedId(part, id)] : [];
  }),
];

const TURNTABLE = upgradedId('quad-legs', 'turntable');
const SNAP = upgradedId('cold-core', 'coldsnap');

/** How many shots and shells the arm's first volley put in the air. */
function firstVolley(id: string, parts: Partial<Build>): number {
  const world = strangeRoom({ leftArm: id, ...parts });
  dummy(world, 420, 450);
  const { charge } = statsOf(world).guns.leftArm!;
  const aimAt = { x: 420, y: 450 };
  // One that charges, and one that marks, fire as they are let go.
  for (let k = 0; k < 300; k++) {
    hold(world, { fire: k < 60 || !(charge || statsOf(world).guns.leftArm!.paint), aimAt });
    if (world.tally.armShots.leftArm > 0) return inTheAir(world);
  }
  throw new Error(`${id} never fired`);
}

const inTheAir = ({ playerBullets, shells }: World): number => playerBullets.count + shells.length;

describe('a volley of every gun', () => {
  it.each(guns)('%s is fired behind you by legs that do, and from across the room', (id) => {
    const once = firstVolley(id, {});
    expect(firstVolley(id, { legs: TURNTABLE })).toBe(2 * once);
    expect(firstVolley(id, { back: 'opposite-number' })).toBe(2 * once);
    expect(firstVolley(id, { legs: TURNTABLE, back: 'opposite-number' })).toBe(4 * once);
  });
});

describe('Cold snap', () => {
  it('makes three volleys of the next one from the mech across the room too', () => {
    const world = strangeRoom({ core: SNAP, leftArm: 'autocannon', back: 'opposite-number' });
    const aimAt = { x: 420, y: 450 };
    const { weapon, frame } = world.player;
    weapon.heat.value = statsOf(world).heat.capacity * 0.8;
    hold(world, { fire: true, aimAt });
    hold(world, { aimAt }, 240);
    expect(weapon.heat.value).toBe(statsOf(world).heat.floor);
    expect(frame.triple.leftArm).toBe(true);
    world.playerBullets.count = 0;
    const before = world.tally.armShots.leftArm;
    hold(world, { fire: true, aimAt });
    hold(world, { aimAt }, 12);
    expect(world.tally.armShots.leftArm - before).toBe(3);
    expect(world.playerBullets.count).toBe(6);
  });
});
