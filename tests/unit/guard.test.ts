import { describe, expect, it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import { loadBuiltInContent } from '../../src/data/content';
import { spawnBullet } from '../../src/sim/bullets';
import type { Enemy } from '../../src/sim/enemies';
import { drainShare } from '../../src/sim/guard';
import { landed } from '../../src/sim/meleeHit';
import { stepsIn } from '../../src/sim/time';
import { statsOf, type World } from '../../src/sim/world';
import { act, acts, ring, until } from './meleeRange';
import { arrive, makeRun, press } from './runWorlds';
import { addTarget } from './shootingRange';

/** Guard: the armour that melee arms give. The sandbox gives a mech its first at once. */

/** A target that does nothing at all, close in front. */
const dummy = (world: World, distance = 50): Enemy => addTarget(world, distance, 1000);

/** How many plain hits one of an arm's is worth. */
function worth(id: string): number {
  const part = loadBuiltInContent().parts.get(id);
  return (part?.slot === 'arm' && part.guardWorth) || 1;
}

/** Tells the world that an arm in the left slot has landed a hit. */
function gainOf(world: World, id: string): void {
  const stats = statsOf(world);
  const arm = stats.guns.leftArm;
  if (!arm) throw new Error(`${id} is not fitted`);
  landed(world, arm, dummy(world), stats);
}

/** An enemy bullet on the cockpit. */
function shoot(world: World): void {
  const { x, y } = world.player;
  const traits = { damage: 1, range: Infinity, pierce: 0, hollow: false };
  spawnBullet(world.enemyBullets, x, y, 0, 60, 3, traits);
}

const pips = (world: World): number => world.player.armour.lost;

describe('guard', () => {
  it('begins with one segment for each melee arm, and only for those', () => {
    const begin = (left: string | null, right: string | null): number => {
      const world = ring({ leftArm: left, rightArm: right });
      act(world);
      return world.player.guard.segments;
    };
    expect(begin('arc-blade', null)).toBe(1);
    expect(begin('arc-blade', 'wrecking-ball')).toBe(2);
    expect(begin('rip-saw', 'autocannon')).toBe(1);
    expect(begin('pile-driver', 'grapple')).toBe(2);
    expect(begin('shock-maul', 'bulwark-shield')).toBe(1);
    expect(begin('autocannon', 'scattergun')).toBe(0);
  });

  it('begins again with the next fight of a run', () => {
    const { world, run } = makeRun(4);
    world.player.build.leftArm = 'arc-blade';
    arrive(world);
    expect(world.player.guard.segments).toBe(0);
    for (let i = 0; i < 600 && run.phase !== 'fighting'; i++) press(world);
    if (run.phase === 'fighting') expect(world.player.guard.segments).toBe(1);
  });

  it('takes one hit whole for each segment, and then the pips pay', () => {
    const world = ring({ leftArm: 'arc-blade' });
    act(world);
    shoot(world);
    act(world);
    expect(world.player.guard.segments).toBe(0);
    expect(pips(world)).toBe(0);
    expect(world.tally.guardBroken).toBe(1);
    expect(world.tally.playerHits).toBe(0);
    // Nothing more can hit you for a moment.
    shoot(world);
    act(world);
    expect(pips(world)).toBe(0);
    acts(world, 40);
    shoot(world);
    act(world);
    expect(pips(world)).toBe(1);
  });

  it('comes back with a few hits, up to two segments for an arm', () => {
    const { hits, perArm } = defaultTuning().guard;
    const world = ring({ leftArm: 'arc-blade', core: 'cold-core' });
    dummy(world);
    act(world);
    world.player.guard.segments = 0;
    until(world, () => world.tally.enemyHits === hits - 1, { fire: true });
    expect(world.player.guard.segments).toBe(0);
    until(world, () => world.tally.enemyHits === hits, { fire: true });
    expect(world.player.guard.segments).toBe(1);
    until(world, () => world.tally.enemyHits === hits * 4, { fire: true });
    expect(world.player.guard.segments).toBe(perArm);
    expect(world.tally.guardGained).toBe(perArm);
  });

  it('comes the faster of an arm whose hits are worth more', () => {
    /** What one hit of an arm gives, as a share of a segment. */
    const gain = (id: string): number => {
      const world = ring({ leftArm: id });
      act(world);
      const { guard } = world.player;
      Object.assign(guard, { segments: 0, part: 0 });
      gainOf(world, id);
      return guard.segments + guard.part;
    };
    const plain = 1 / defaultTuning().guard.hits;
    expect(gain('arc-blade')).toBeCloseTo(plain);
    expect(gain('grapple')).toBeCloseTo(plain * worth('grapple'));
    expect(gain('wrecking-ball')).toBeCloseTo(plain * worth('wrecking-ball'));
    expect(worth('grapple')).toBeGreaterThan(1);
  });

  it('is worth no more for a blow that strikes a crowd', () => {
    const world = ring({ leftArm: 'arc-blade' });
    for (let i = 0; i < 4; i++) dummy(world, 40 + i * 3);
    act(world);
    Object.assign(world.player.guard, { segments: 0, part: 0 });
    until(world, () => world.tally.enemyHits === 4, { fire: true });
    expect(world.tally.sweeps).toBe(1);
    expect(world.player.guard.segments).toBe(0);
    expect(world.player.guard.part).toBeCloseTo(1 / defaultTuning().guard.hits);
  });

  it('does not come of a gun’s hits', () => {
    const world = ring({ leftArm: 'arc-blade', rightArm: 'autocannon' });
    dummy(world, 200);
    act(world);
    world.player.guard.segments = 0;
    until(world, () => world.tally.enemyHits >= 9, { fire: true });
    expect(world.player.guard.segments).toBe(0);
  });

  it('goes again, a segment at a time, once nothing has been hit for a while', () => {
    const world = ring({ leftArm: 'arc-blade', rightArm: 'arc-blade' });
    act(world);
    const { guard } = world.player;
    guard.segments = 3;
    const { idleMs, drainMs } = defaultTuning().guard;
    const drain = stepsIn(drainMs);
    acts(world, stepsIn(idleMs) - 1);
    expect(guard.segments).toBe(3);
    expect(drainShare(guard, statsOf(world).guard)).toBe(1);
    acts(world, drain / 2);
    expect(drainShare(guard, statsOf(world).guard)).toBeCloseTo(0.5, 1);
    acts(world, drain / 2 + 1);
    expect(guard.segments).toBe(2);
    acts(world, drain);
    expect(guard.segments).toBe(1);
    expect(world.tally.guardBroken).toBe(0);
  });

  it('is only as much as the arms that still work can hold', () => {
    const world = ring({ leftArm: 'arc-blade', rightArm: 'rip-saw' });
    act(world);
    world.player.guard.segments = 9;
    act(world);
    expect(world.player.guard.segments).toBe(defaultTuning().guard.most);
    world.player.armour.offline.rightArm = true;
    act(world);
    expect(world.player.guard.segments).toBe(2);
    world.player.armour.offline.leftArm = true;
    act(world);
    expect(world.player.guard.segments).toBe(0);
  });

  it('leaves a hit to the aegis first', () => {
    const world = ring({ leftArm: 'arc-blade', back: 'aegis-projector' });
    act(world, { ability: true });
    shoot(world);
    act(world);
    expect(world.tally.aegisBroken).toBe(1);
    expect(world.player.guard.segments).toBe(1);
  });
});
