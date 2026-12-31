import { describe, expect, it } from 'vitest';
import { loadBuiltInContent } from '../../src/data/content';
import { upgradedId } from '../../src/sim/madeParts';
import { show } from './stages';
import { dummy, strangeRoom } from './strangeFit';

/** Your mech as it is drawn, on every pair of legs, with arms and back parts that were not made beside them. */

const { parts } = loadBuiltInContent();
const idsOf = (slot: string): string[] =>
  [...parts.values()].filter((part) => part.slot === slot && !part.base).map(({ id }) => id);
const legs = idsOf('legs');
const melee = [...parts.values()].flatMap((part) =>
  part.slot === 'arm' && !part.base && part.family === 'melee' ? [part.id] : [],
);

describe('a mech off the floor', () => {
  it.each(legs)('goes up whole on %s, and comes back down to where it was', (id) => {
    const world = strangeRoom({ legs: id, back: upgradedId('vector-jets', 'updraft') });
    const { mech, play } = show(world);
    const { liftPx } = world.tuning.together;
    play(60);
    expect(mech.height).toBeCloseTo(0, 1);
    play(1, { ability: true });
    play(25);
    expect(mech.height).toBeGreaterThan(liftPx * 0.9);
    play(180);
    expect(mech.height).toBeCloseTo(0, 1);
  });

  it('goes up in a jump, and any of yours across the room with it', () => {
    const world = strangeRoom({
      legs: upgradedId('quad-legs', 'leap'),
      leftArm: 'arc-blade',
      back: 'opposite-number',
    });
    const { mech, strange, play } = show(world);
    play(60);
    // The mechs across the room are the last thing the strange parts put on the stage.
    const { position: yours } = mech.model!.rig.root;
    const { position: across } = strange.root.children.at(-1)!.children[0];
    const [was, wasToo] = [yours.y, across.y];
    let [high, highToo] = [0, 0];
    for (let k = 0; k < 30; k++) {
      play(1, { moveX: 1, dash: k === 0, aimAt: { x: 700, y: 450 } });
      high = Math.max(high, yours.y - was);
      highToo = Math.max(highToo, across.y - wasToo);
    }
    const { jumpPx } = world.tuning.gear;
    expect(high).toBeGreaterThan(jumpPx * 0.8);
    expect(highToo).toBeGreaterThan(jumpPx * 0.8);
    play(60);
    expect(mech.height).toBe(0);
  });
});

describe('every melee arm', () => {
  it.each(legs)('is drawn at its work on %s, across the room too', (id) => {
    for (const arm of melee) {
      const world = strangeRoom({ legs: id, leftArm: arm, back: 'opposite-number' });
      dummy(world, 370, 450);
      const { mech, play } = show(world);
      const aimAt = { x: 370, y: 450 };
      play(40, { fire: true, aimAt });
      play(10, { aimAt });
      play(20, { fire: true, aimAt, moveX: 1, dash: true });
      const { x, y, z } = mech.model!.rig.root.position;
      expect([x, y, z].every(Number.isFinite), arm).toBe(true);
    }
  });
});
