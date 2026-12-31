import { describe, expect, it } from 'vitest';
import { spawnBullet } from '../../src/sim/bullets';
import { slotKinds } from '../../src/sim/build';
import { abilitiesOf } from '../../src/sim/abilities';
import { heatShare } from '../../src/sim/heat';
import { statsOf } from '../../src/sim/world';
import { put } from './foes';
import { dummy, hold, strangeRoom } from './strangeFit';

/** The strange cores: what each says it does, it does. */

describe('Held breath', () => {
  it('all but stops the enemies and their bullets while you stand, and lets them go on as you move', () => {
    const world = strangeRoom({ core: 'held-breath' });
    const husk = put(world, 'husk', { x: 900, y: 450 });
    hold(world, {}, 30);
    const [x, age] = [husk.x, husk.age];
    spawnBullet(world.enemyBullets, 900, 200, Math.PI, 300, 5);
    /** Where that one is, among what the husk may have fired. */
    const flown = () => {
      const { x, y, count } = world.enemyBullets;
      return 900 - x[y.subarray(0, count).indexOf(200)]!;
    };
    hold(world, {}, 60);
    expect(flown()).toBeLessThan(300 * 0.08);
    expect(husk.age - age).toBeLessThanOrEqual(4);
    expect(x - husk.x).toBeLessThan(6);
    expect(world.tally.strange.holds).toBe(1);
    hold(world, { moveY: 1 }, 60);
    expect(husk.age - age).toBeGreaterThan(50);
    expect(flown()).toBeGreaterThan(300 * 0.7);
    expect(world.tally.strange.goesOn).toBe(1);
  });

  it('holds your heat with the room, an overheat too, so that standing and firing must end', () => {
    const world = strangeRoom({ core: 'held-breath', leftArm: 'autocannon' });
    hold(world, {}, 30);
    const { heat } = world.player.weapon;
    hold(world, { fire: true }, 60 * 6);
    expect(heat.lockAge).not.toBeNull();
    hold(world, {}, 120);
    expect(heat.lockAge).not.toBeNull();
    hold(world, { moveY: 1 }, 60);
    hold(world, { moveY: -1 }, 60);
    expect(heat.lockAge).toBeNull();
    expect(heatShare(heat, statsOf(world).heat)).toBe(0);
  });
});

describe('Lean core', () => {
  it('never cools by itself, and is cooled by each bullet that passes near', () => {
    const world = strangeRoom({ core: 'lean-core', leftArm: 'autocannon' });
    world.invulnerable = false;
    const { heat } = world.player.weapon;
    hold(world, { fire: true }, 120);
    const hot = heat.value;
    hold(world, {}, 600);
    expect(heat.value).toBe(hot);
    // It passes 26 px off, which would be too far for any other core.
    spawnBullet(world.enemyBullets, 400, 450 + 26 + 9, Math.PI, 400, 5);
    hold(world, {}, 30);
    expect([world.tally.grazes, world.tally.playerHits]).toEqual([1, 0]);
    expect(hot - heat.value).toBeCloseTo(24, 9);
  });

  it('locks for longer than any other once it overheats', () => {
    const [lean, plain] = [strangeRoom({ core: 'lean-core' }), strangeRoom({})];
    expect(statsOf(lean).heat.lockoutMs).toBeGreaterThan(2 * statsOf(plain).heat.lockoutMs);
  });
});

describe('Open frame', () => {
  it('takes arms on the head and the back, and fires all four together', () => {
    const arms = ['leftArm', 'rightArm', 'head', 'back'] as const;
    const world = strangeRoom({
      core: 'open-frame',
      ...Object.fromEntries(arms.map((slot) => [slot, 'autocannon'])),
    });
    const kinds = slotKinds(world.player.build, world.content.parts);
    expect(arms.map((slot) => kinds[slot])).toEqual(['arm', 'arm', 'arm', 'arm']);
    hold(world, { fire: true, aimAt: { x: 900, y: 450 } });
    expect(world.playerBullets.count).toBe(4);
    expect(Object.values(world.tally.armShots)).toEqual([1, 1, 1, 1]);
    // Little armour.
    const pips = [...world.content.parts.values()].flatMap((p) =>
      p.slot === 'core' ? p.pips : [],
    );
    expect(statsOf(world).armour.pips).toBe(Math.min(...pips));
  });

  it('meets all four streams where you point', () => {
    const world = strangeRoom({
      core: 'open-frame',
      ...{ leftArm: 'autocannon', rightArm: 'autocannon', head: 'autocannon', back: 'autocannon' },
    });
    const target = dummy(world, 800, 450);
    hold(world, { fire: true, aimAt: { x: target.x, y: target.y } });
    hold(world, {}, 60);
    expect(target.harm).toBe(4);
  });
});

describe('Unison frame', () => {
  it('takes back parts on the right arm and the head, and Q uses all three', () => {
    const world = strangeRoom({
      core: 'unison-frame',
      ...{ rightArm: 'razor-fins', head: 'stillness', back: 'pulse' },
    });
    spawnBullet(world.enemyBullets, 340, 450, 0, 0, 5);
    expect(abilitiesOf(world.player, statsOf(world)).map(({ kind }) => kind)).toEqual([
      'vent',
      'stillness',
      'pulse',
    ]);
    world.player.weapon.heat.value = 50;
    hold(world, { ability: true });
    expect([world.tally.vents, world.tally.stills, world.tally.pulses]).toEqual([1, 1, 1]);
    expect(world.enemyBullets.count).toBe(0);
  });
});
