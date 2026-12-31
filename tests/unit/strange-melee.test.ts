import { describe, expect, it } from 'vitest';
import { isMelee } from '../../src/sim/meleeStats';
import { statsOf } from '../../src/sim/world';
import { blowOf } from './meleeRange';
import { dummy, hold, strangeRoom } from './strangeFit';

/** Where the strange parts meet the melee arms: a hand that is one of them, and a mech across the room that strikes with you. */

describe('Borrowed hand', () => {
  it('is a melee arm: it gives guard, and staggers what it strikes', () => {
    const world = strangeRoom({ leftArm: 'borrowed-hand' });
    expect(isMelee(world.content.parts.get('borrowed-hand') as never)).toBe(true);
    const far = dummy(world, 900, 450);
    const before = world.player.guard.segments + world.player.guard.part;
    expect(statsOf(world).guard.arms).toBe(1);
    hold(world, { fire: true, aimAt: far }, 30);
    expect(far.harm).toBeGreaterThan(0);
    expect(far.stagger).toBeGreaterThan(0);
    const { segments, part } = world.player.guard;
    expect(segments + part).toBeGreaterThan(before);
  });
});

describe('a mech across the room', () => {
  // You stand at (300, 450) in a room 1200 wide, so it is at (900, 450).
  it.each(['pile-driver', 'shock-maul', 'arc-blade'])('strikes with your %s, for less', (id) => {
    const world = strangeRoom({ leftArm: id, back: 'opposite-number' });
    hold(world, {}, 2);
    const [double] = world.player.strange.doubles;
    expect(double.x).toBeCloseTo(900, 0);
    // It points back at what you point at, so what is between you is before you both.
    const target = dummy(world, double.x - 60, 450);
    const { guard } = world.player;
    const kept = guard.segments + guard.part;
    hold(world, { fire: true, aimAt: { x: 600, y: 450 } }, 60);
    hold(world, { aimAt: { x: 600, y: 450 } }, 40);
    const blow = blowOf(id) * statsOf(world).backs.back.opposite!.damageShare;
    const blows = target.harm / blow;
    expect(blows).toBeGreaterThan(0.99);
    expect(blows).toBeCloseTo(Math.round(blows), 5);
    expect(guard.segments + guard.part).toBe(kept);
  });

  it.each(['wrecking-ball', 'rip-saw', 'grapple', 'borrowed-hand', 'sinkhole'])(
    'leaves your %s to you',
    (id) => {
      const world = strangeRoom({ leftArm: id, back: 'opposite-number' });
      const target = dummy(world, 850, 450);
      hold(world, { fire: true, aimAt: { x: 340, y: 450 } }, 90);
      hold(world, { aimAt: { x: 340, y: 450 } }, 90);
      expect(target.harm).toBe(0);
    },
  );
});
