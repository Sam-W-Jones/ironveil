import { describe, expect, it } from 'vitest';
import {
  createArmour,
  isDown,
  offlineSlots,
  partToLose,
  pipsLeft,
  repairAll,
} from '../../src/sim/armour';
import { mechStats, noneOffline, SLOT_NAMES, type Build, type SlotName } from '../../src/sim/build';
import { PLAIN_BULLET, spawnBullet } from '../../src/sim/bullets';
import { NO_INPUT } from '../../src/sim/player';
import { Rng } from '../../src/sim/rng';
import { statsOf, step, type World } from '../../src/sim/world';
import { makeWorld } from './worlds';

/**
 * A quiet room with the starting build (fission core with 3 pips, biped
 * legs, autocannon in the left arm), and no invulnerability after a hit, so
 * each step can take one.
 */
function quiet(seed = 1): World {
  const world = makeWorld(seed, 0);
  world.tuning.armour.hitInvulnMs = 0;
  return world;
}

/** Hits the mech once, with a still bullet at its cockpit. */
function hit(world: World, damage = 1): void {
  const { x, y } = world.player;
  spawnBullet(world.enemyBullets, x, y, 0, 0, 5, { ...PLAIN_BULLET, damage });
  step(world, NO_INPUT);
}

const pips = (world: World) => pipsLeft(world.player.armour, statsOf(world).armour);

const HEAVY: Build = {
  core: 'overclocked-core',
  legs: 'biped-legs',
  leftArm: 'charge-lance',
  rightArm: 'scattergun',
  head: 'scanner',
  back: 'pulse',
};

describe('parts as health', () => {
  it('takes the pips first, and losing the last one leaves the mech up', () => {
    const world = quiet();
    for (const left of [2, 1, 0]) {
      hit(world);
      expect(pips(world)).toBe(left);
      expect(world.player.armour.lastLost).toBeNull();
    }
    expect(offlineSlots(world.player.armour)).toEqual([]);
    expect(isDown(world.player.armour)).toBe(false);
  });

  it('lets no damage past the pips while any are left', () => {
    const world = quiet();
    hit(world);
    hit(world);
    hit(world, 3);
    expect(pips(world)).toBe(0);
    expect(offlineSlots(world.player.armour)).toEqual([]);
  });

  it('then takes one working part a hit, the core last, and the next hit downs the mech', () => {
    const world = quiet();
    for (let i = 0; i < 3; i++) hit(world);
    const { armour } = world.player;
    const lost: (SlotName | null)[] = [];
    for (let i = 0; i < 3; i++) {
      hit(world, 3);
      lost.push(armour.lastLost);
      expect(isDown(armour)).toBe(false);
    }
    // The legs and the arm in some order, never an empty slot, then the core.
    expect(new Set(lost.slice(0, 2))).toEqual(new Set(['legs', 'leftArm']));
    expect(lost[2]).toBe('core');
    expect(offlineSlots(armour)).toEqual(['core', 'legs', 'leftArm']);
    // The seventh hit.
    hit(world);
    expect(isDown(armour)).toBe(true);
  });

  it('picks evenly among the working parts but the core, by the seeded generator', () => {
    const counts = new Map<SlotName | null, number>();
    for (let seed = 1; seed <= 500; seed++) {
      const first = partToLose(createArmour(), HEAVY, new Rng(seed));
      counts.set(first, (counts.get(first) ?? 0) + 1);
    }
    // Five parts but the core, about 100 each.
    expect([...counts.keys()].sort()).toEqual(['back', 'head', 'leftArm', 'legs', 'rightArm']);
    for (const [slot, count] of counts) expect(count, slot ?? 'none').toBeGreaterThan(70);
  });

  it('loses parts in the same order from the same seed', () => {
    const order = (seed: number) => {
      const armour = createArmour();
      const rng = new Rng(seed);
      const lost: (SlotName | null)[] = [];
      for (let i = 0; i < 7; i++) {
        const slot = partToLose(armour, HEAVY, rng);
        if (slot) armour.offline[slot] = true;
        lost.push(slot);
      }
      return lost;
    };
    expect(order(7)).toEqual(order(7));
    expect(order(7).slice(5)).toEqual(['core', null]);
    const orders = new Set(Array.from({ length: 20 }, (_, i) => order(i + 1).join()));
    expect(orders.size).toBeGreaterThan(10);
  });

  it('draws from the generator only when there is a choice', () => {
    const armour = createArmour();
    const build: Build = { ...HEAVY, rightArm: null, head: null, back: null };
    armour.offline.legs = true;
    const rng = new Rng(3);
    const twin = new Rng(3);
    expect(partToLose(armour, build, rng)).toBe('leftArm');
    armour.offline.leftArm = true;
    expect(partToLose(armour, build, rng)).toBe('core');
    expect(rng.next()).toBe(twin.next());
  });

  it('comes back in full with the room, or from the repair button', () => {
    const world = quiet();
    for (let i = 0; i < 5; i++) hit(world);
    expect(offlineSlots(world.player.armour).length).toBe(2);
    repairAll(world.player.armour);
    expect(pips(world)).toBe(3);
    expect(offlineSlots(world.player.armour)).toEqual([]);
    expect(world.player.armour.lastLost).toBeNull();
  });
});

describe('an offline part', () => {
  const world = quiet();
  const { content, tuning } = world;
  const start = world.player.build;
  const offline = (...slots: SlotName[]) => {
    const flags = noneOffline();
    for (const slot of slots) flags[slot] = true;
    return flags;
  };
  const working = mechStats(HEAVY, content, tuning);

  it('leaves the legs walking at 60% and waiting twice as long to dash', () => {
    const stats = mechStats(start, content, tuning, offline('legs'));
    expect(stats.player.moveSpeed).toBeCloseTo(220 * 0.6, 9);
    expect(stats.dash.cooldownMs).toBe(1800);
    expect(stats.dash.distance).toBe(140);
  });

  it('leaves the core holding half its heat', () => {
    const stats = mechStats(start, content, tuning, offline('core'));
    expect(stats.heat.capacity).toBe(50);
    expect(stats.heat.coolRate).toBe(30);
    expect(stats.armour.pips).toBe(3);
  });

  it('leaves an arm firing single, uncharged shots, no faster or hotter than allowed', () => {
    const stats = mechStats(HEAVY, content, tuning, offline('leftArm', 'rightArm'));
    expect(stats.guns.leftArm).toEqual({
      patternId: 'charge-lance',
      fireRate: 1.5,
      heatPerShot: 3,
      barrelLength: 34,
      charge: null,
      single: true,
      family: 'beam',
    });
    expect(stats.guns.rightArm).toMatchObject({ fireRate: 2, heatPerShot: 3, single: true });
  });

  it('leaves a head or back doing nothing', () => {
    expect(working.scanner).not.toBeNull();
    expect(working.backs.back.pulse).not.toBeNull();
    const stats = mechStats(HEAVY, content, tuning, offline('head', 'back'));
    expect(stats.scanner).toBeNull();
    expect(stats.backs.back.pulse).toBeNull();
  });

  it('still draws power, weighs and adds heat', () => {
    const all = offline(...SLOT_NAMES);
    expect(mechStats(HEAVY, content, tuning, all).budget).toEqual(working.budget);
  });

  it('follows the sliders', () => {
    const own = structuredClone(tuning);
    own.offline.legsSpeedShare = 0.5;
    own.offline.coreHeatShare = 0.25;
    const stats = mechStats(start, content, own, offline('legs', 'core'));
    expect(stats.player.moveSpeed).toBe(110);
    expect(stats.heat.capacity).toBe(25);
  });
});

describe('an offline arm in the room', () => {
  it('fires one bullet of its pattern a shot, twice a second', () => {
    const world = quiet();
    const { build, armour } = world.player;
    build.leftArm = null;
    build.rightArm = 'scattergun';
    const fire = { ...NO_INPUT, aimAt: { x: 640, y: 0 }, fire: true };
    // Working, a shot is eight pellets.
    step(world, fire);
    expect(world.playerBullets.count).toBe(8);
    world.playerBullets.count = 0;
    armour.offline.rightArm = true;
    // Its next shot, once the working shot's reload is over, is one pellet.
    while (world.tally.shots === 1) step(world, fire);
    expect(world.tick).toBe(31);
    expect(world.playerBullets.count).toBe(1);
    // Then one every 30 steps.
    for (let i = 0; i < 90; i++) step(world, fire);
    expect(world.tally.shots).toBe(5);
  });
});
