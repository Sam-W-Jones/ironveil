import { describe, expect, it } from 'vitest';
import { loadBuiltInContent } from '../../src/data/content';
import type { Build } from '../../src/sim/build';
import { isMelee } from '../../src/sim/meleeStats';
import { statsOf } from '../../src/sim/world';
import { checkSound } from './oddPlay';
import { dummy, hold, strangeRoom } from './strangeFit';

/**
 * The parts that work with a kind of arm, with every arm there is: those made
 * beside them, and those made by others.
 */

const content = loadBuiltInContent();
const plain = [...content.parts.values()].filter(({ base }) => !base);
const arms = plain.flatMap((part) => (part.slot === 'arm' ? [part] : []));
const servers = plain.filter((part) => 'serves' in part && part.serves !== undefined);

/** Everything a hand can ask for, one after another, among a crowd with something in the air. */
function play(parts: Partial<Build>): void {
  const world = strangeRoom(parts);
  const foes = [340, 390, 520].map((x) => dummy(world, x, 450));
  const aimAt = { x: 380, y: 450 };
  for (const ability of [false, true]) {
    hold(world, { fire: true, aimAt }, 40);
    hold(world, { aimAt, ability }, 25);
    hold(world, { fire: true, aimAt, moveX: 1, dash: true }, 25);
    hold(world, { fire: true, aimAt, ability }, 40);
    checkSound(world);
  }
  for (const { harm, x, y } of foes) expect(Number.isFinite(harm + x + y)).toBe(true);
}

describe('the kind of each arm', () => {
  it('is melee for those that strike, and only for those', () => {
    for (const arm of arms) expect(arm.family === 'melee', arm.id).toBe(isMelee(arm));
  });

  it.each(servers.map(({ id, slot }) => [id, slot] as const))(
    '%s works with every arm, alone, beside a gun and across the room',
    (id, slot) => {
      for (const arm of arms) {
        play({ [slot]: id, leftArm: arm.id });
        play({ [slot]: id, leftArm: arm.id, rightArm: 'scattergun' });
        // A second mech needs the back, so a head is tried with it.
        if (slot === 'head') play({ head: id, leftArm: arm.id, back: 'opposite-number' });
      }
    },
  );

  it('goes four at once in an open frame, with a head or a back part of any kind', () => {
    const four = ['arc-blade', 'missile-pod', 'beam-cutter', 'spotter-drone'];
    play({ core: 'open-frame', leftArm: four[0], rightArm: four[1], head: four[2], back: four[3] });
  });
});

describe('a near sight', () => {
  const STRIKES = ['arc-blade', 'wrecking-ball', 'pile-driver', 'shock-maul', 'borrowed-hand'];

  it.each(STRIKES)('has %s strike what comes in reach, wherever you point', (id) => {
    const world = strangeRoom({ head: 'near-sight', leftArm: id });
    const near = dummy(world, 240, 450);
    // You point the other way, and never press.
    hold(world, { aimAt: { x: 600, y: 450 } }, 150);
    expect(near.harm).toBeGreaterThan(0);
  });

  it.each(['rip-saw', 'grapple'])('leaves %s, which would carry you off, to your trigger', (id) => {
    const world = strangeRoom({ head: 'near-sight', leftArm: id });
    const near = dummy(world, 350, 450);
    const { x, y } = world.player;
    hold(world, { aimAt: near }, 90);
    expect(near.harm).toBe(0);
    expect(world.player).toMatchObject({ x, y });
    hold(world, { aimAt: near, fire: true }, 90);
    expect(near.harm).toBeGreaterThan(0);
  });
});

describe('a missile rack', () => {
  it('feeds a painting arm: it marks faster, and its missiles come off the rack', () => {
    const steps = (back: string | null): number => {
      const world = strangeRoom({ leftArm: 'missile-pod^painted', back });
      const foes = [430, 470, 510, 550].map((x) => dummy(world, x, 450));
      let k = 0;
      while (world.player.weapon.guns.leftArm.marks.length < foes.length && k < 400) {
        hold(world, { fire: true, aimAt: foes[k % foes.length] });
        k += 1;
      }
      if (back) {
        hold(world, {}, 2);
        // It has begun to reload.
        expect(Math.floor(world.player.backs.back.gear.rounds!)).toBe(24 - foes.length);
      }
      return k;
    };
    expect(steps('missile-rack')).toBeLessThan(steps(null));
  });
});

describe('a pyrometer', () => {
  it.each(['arc-blade', 'wrecking-ball', 'rip-saw', 'pile-driver', 'shock-maul', 'borrowed-hand'])(
    'has %s hit harder the hotter you run',
    (id) => {
      const at = (share: number): number => {
        const world = strangeRoom({ head: 'pyrometer', leftArm: id });
        const { heat } = statsOf(world);
        const foe = dummy(world, 350, 450);
        for (let k = 0; k < 90; k++) {
          world.player.weapon.heat.value = heat.capacity * share;
          hold(world, { fire: k < 80, aimAt: foe });
        }
        return foe.harm;
      };
      expect(at(0.7)).toBeGreaterThan(at(0) * 1.2);
    },
  );
});

describe('a coupling', () => {
  it('that throws the shield takes a strike of any melee arm', () => {
    for (const { id, family } of arms) {
      if (family !== 'melee') continue;
      const world = strangeRoom({ leftArm: 'bulwark-shield', rightArm: id });
      const foe = dummy(world, 350, 450);
      for (let k = 0; k < 200 && !world.tally.moments.throw; k++) {
        // Held for as long as each needs, and let go for a moment for one that charges.
        hold(world, { fire: k % 90 < 75, aimAt: foe });
        world.player.weapon.heat.value = 0;
      }
      expect(world.tally.moments.throw ?? 0, id).toBeGreaterThan(0);
    }
  });
});
