import { describe, expect, it } from 'vitest';
import type { PartDef } from '../../src/data/schemas';
import { loadBuiltInContent } from '../../src/data/content';
import { buildArena } from '../../src/sim/arena';
import { isDown, pipsLeft } from '../../src/sim/armour';
import { bodyFits } from '../../src/sim/body';
import { budgetOf } from '../../src/sim/budget';
import { fittedParts, partOf, type Build } from '../../src/sim/build';
import { spawnBullet } from '../../src/sim/bullets';
import { isOverheated } from '../../src/sim/heat';
import { NO_INPUT } from '../../src/sim/player';
import { Rng } from '../../src/sim/rng';
import { rebuildArena } from '../../src/sim/room';
import { statsOf, step, type World } from '../../src/sim/world';
import { play, roomWith } from './foes';
import { makeRun } from './runWorlds';
import { fitted, hold, rest, right } from './shootingRange';

/** The Veil-touched core and legs of Phase 5: working, and offline. The rest are in veil-gear.test.ts. */

const content = loadBuiltInContent();

describe('the null core', () => {
  /** A mech whose autocannon would overheat any other core. */
  const hot = (parts: Partial<Build> = {}): World => fitted({ core: 'null-core', ...parts });
  /** Holds the trigger until the heat has burned the armour this many times in all. */
  function burn(world: World, times: number): void {
    for (let n = 0; n < 6000 && world.tally.burns < times; n++) step(world, right(world, true));
    expect(world.tally.burns).toBe(times);
  }
  /** The same once, from just under the limit: offline arms fire too seldom to get there by themselves. */
  function burnAgain(world: World): void {
    const { burns } = world.tally;
    for (let n = 0; n < 600 && world.tally.burns === burns; n++) {
      world.player.weapon.heat.value = statsOf(world).heat.capacity - 0.1;
      step(world, right(world, true));
    }
    expect(world.tally.burns).toBe(burns + 1);
  }

  it('costs a pip in place of an overheat, takes heat off, and never locks the guns', () => {
    const world = hot();
    const { heat } = world.player.weapon;
    const { heatCapacity, heatPerPip } = partOf(world.content, 'null-core', 'core');
    let longest = 0;
    let last = 0;
    let shots = 0;
    while (world.tally.burns === 0) {
      step(world, right(world, true));
      expect(isOverheated(heat)).toBe(false);
      last = world.tally.shots > shots ? 0 : last + 1;
      longest = Math.max(longest, last);
      shots = world.tally.shots;
    }
    expect(heat.value).toBe(heatCapacity - heatPerPip!);
    expect(pipsLeft(world.player.armour, statsOf(world).armour)).toBe(2);
    expect(world.player.armour.sinceBurn).toBe(0);
    hold(world, 20);
    // The gun has never waited longer than it does between two shots.
    expect(longest).toBeLessThanOrEqual(8);
    expect(world.tally.shots).toBeGreaterThan(shots + 1);
  });

  it('is no hit: it protects from nothing, and is not counted as one', () => {
    const world = hot();
    burn(world, 1);
    expect(world.tally.playerHits).toBe(0);
    expect(world.player.armour.sinceHit).toBeNull();
    spawnBullet(world.enemyBullets, world.player.x, world.player.y, 0, 1, 4);
    rest(world, 1);
    expect(world.tally.playerHits).toBe(1);
  });

  it('takes the parts one by one once the pips are gone, the core last, and then the mech', () => {
    const world = hot({ head: 'coolant-head', back: 'pulse' });
    const { armour } = world.player;
    burn(world, 3);
    expect(pipsLeft(armour, statsOf(world).armour)).toBe(0);
    expect(Object.values(armour.offline)).not.toContain(true);
    // Its last pip was no floor. Legs, arm, head and back, in some order...
    for (let n = 1; n <= 4; n++) {
      burnAgain(world);
      expect(Object.values(armour.offline).filter(Boolean)).toHaveLength(n);
      expect(armour.offline.core).toBe(false);
      expect(armour.offline[armour.lastLost!]).toBe(true);
    }
    // ...then the core, which still burns while it is offline...
    burnAgain(world);
    expect(armour.offline.core).toBe(true);
    expect(isDown(armour)).toBe(false);
    // ...and then you.
    burnAgain(world);
    expect(isDown(armour)).toBe(true);
    expect(world.tally).toMatchObject({ partsLost: 5, playerHits: 0 });
  });

  it('holds less heat offline, and burns at that', () => {
    const world = hot();
    world.player.armour.offline.core = true;
    const { capacity, heatPerPip } = statsOf(world).heat;
    expect(capacity).toBe(140 * world.tuning.offline.coreHeatShare);
    expect(heatPerPip).toBe(100);
    burn(world, 1);
    // It takes off all there was, and no more.
    expect(world.player.weapon.heat.value).toBe(0);
  });

  it('costs nothing while the debug toggle keeps harm off, though the heat still falls', () => {
    const world = hot();
    world.invulnerable = true;
    let hottest = 0;
    for (let n = 0; n < 900; n++) {
      step(world, right(world, true));
      hottest = Math.max(hottest, world.player.weapon.heat.value);
    }
    expect(hottest).toBeLessThan(140);
    expect(hottest).toBeGreaterThan(130);
    expect(world.tally.burns).toBe(0);
    expect(world.player.armour.lost).toBe(0);
  });

  it('is not stopped by an aegis or a dash, since nothing hit you', () => {
    const world = hot({ back: 'aegis-projector' });
    step(world, right(world, false, { ability: true }));
    expect(world.player.backs.back.aegis.up).not.toBeNull();
    world.player.weapon.heat.value = statsOf(world).heat.capacity - 1;
    step(world, right(world, true, { dash: true }));
    expect(world.tally).toMatchObject({ burns: 1, aegisBroken: 0 });
    expect(world.player.backs.back.aegis.up).not.toBeNull();
  });

  it('burns once in a step, however much heat came in it', () => {
    const world = hot({ leftArm: 'bulwark-shield', rightArm: 'bulwark-shield' });
    hold(world, 1);
    world.player.weapon.heat.value = statsOf(world).heat.capacity - 1;
    for (let n = 0; n < 40; n++) {
      spawnBullet(world.enemyBullets, world.player.x + 40, world.player.y, Math.PI, 1200, 4);
    }
    hold(world, 1);
    expect(world.tally.blocks).toBeGreaterThan(20);
    expect(world.tally.burns).toBe(1);
  });

  it('frees guns an overheat had locked under the core before it', () => {
    const world = fitted({});
    while (!isOverheated(world.player.weapon.heat)) hold(world, 1);
    world.player.build.core = 'null-core';
    hold(world, 1);
    expect(isOverheated(world.player.weapon.heat)).toBe(false);
  });

  it('never stands at its limit from heat load alone, even offline, whatever is fitted', () => {
    // At the limit every shot would cost armour. An arm that fires by itself would then kill you.
    const most = (slot: PartDef['slot']): PartDef =>
      [...content.parts.values()]
        .filter((part) => part.slot === slot)
        .reduce((a, b) => (b.heatLoad > a.heatLoad ? b : a));
    const build = {
      ...{ core: 'null-core', legs: most('legs').id, head: most('head').id, back: most('back').id },
      ...{ leftArm: most('arm').id, rightArm: most('arm').id },
    };
    const { heatLoad } = budgetOf(fittedParts(build, content.parts));
    const world = fitted(build);
    world.player.armour.offline.core = true;
    expect(statsOf(world).heat.capacity - heatLoad).toBeGreaterThan(10);
  });

  it('counts what it costs in a run as damage taken', () => {
    const { world, run } = makeRun(1, false);
    world.player.build.core = 'null-core';
    burn(world, 2);
    expect(run.stats.damageTaken).toBe(2);
  });
});

describe('the slip legs', () => {
  const slip = { legs: 'slip-legs' };
  const east = { ...NO_INPUT, moveX: 1 };
  /** Dashes right from where the mech is, and returns how far it got, with the walking out of it. */
  function dash(world: World): number {
    const from = world.player.x;
    const steps = Math.ceil((statsOf(world).dash.durationMs / 1000) * 60);
    step(world, { ...east, dash: true });
    play(world, steps - 1);
    return world.player.x - from;
  }

  it('go as far as they say in the open', () => {
    const world = roomWith(slip);
    expect(dash(world)).toBeCloseTo(170, 6);
    expect(world.player.dash.reach).toBe(170);
  });

  it('go through cover that stops other legs', () => {
    const wall = [{ x: 260, y: 400, w: 60, h: 100 }];
    const plain = roomWith({}, wall);
    dash(plain);
    expect(plain.player.x).toBeCloseTo(260 - 14, 6);
    const world = roomWith(slip, wall);
    expect(dash(world)).toBeCloseTo(170, 6);
    expect(bodyFits(world.player, 14, world.arena)).toBe(true);
  });

  it('stretch or shorten to the nearest clear spot', () => {
    // The end of the dash, at 370, is nearer the far side here...
    const far = roomWith(slip, [{ x: 300, y: 400, w: 80, h: 100 }]);
    dash(far);
    expect(far.player.x).toBeGreaterThanOrEqual(380 + 14 - 1e-6);
    expect(far.player.x).toBeLessThan(380 + 14 + 2);
    // ...and nearer this side here.
    const near = roomWith(slip, [{ x: 360, y: 400, w: 200, h: 100 }]);
    dash(near);
    expect(near.player.x).toBeLessThanOrEqual(360 - 14 + 1e-6);
    expect(near.player.x).toBeGreaterThan(360 - 14 - 2);
  });

  it('stop at the outer walls, and slide along them', () => {
    const world = roomWith(slip);
    Object.assign(world.player, { x: 1100, prevX: 1100, y: 60, prevY: 60 });
    step(world, { ...NO_INPUT, moveX: 1, moveY: -1, dash: true });
    play(world, 12);
    // 24 px of wall and 14 of body.
    expect(world.player.y).toBeCloseTo(38, 6);
    expect(world.player.x).toBeCloseTo(1162, 6);
  });

  it('always end clear of cover and on the floor, in every room, from anywhere, any way', () => {
    const rng = new Rng(7);
    let through = 0;
    for (const def of content.rooms.values()) {
      const world = roomWith(slip);
      Object.assign(world.room, structuredClone(def));
      rebuildArena(world);
      const { floor } = world.arena;
      const { cover } = buildArena(def);
      for (let n = 0; n < 40; n++) {
        const at = { x: floor.x + rng.next() * floor.w, y: floor.y + rng.next() * floor.h };
        if (!bodyFits(at, 14, world.arena)) continue;
        Object.assign(world.player, { ...at, prevX: at.x, prevY: at.y });
        Object.assign(world.player.dash, { age: null, spent: 0, waiting: null });
        const angle = rng.next() * 2 * Math.PI;
        const way = { moveX: Math.cos(angle), moveY: Math.sin(angle) };
        step(world, { ...NO_INPUT, ...way, dash: true });
        let inside = false;
        play(world, 11, () => {
          const { x, y } = world.player;
          expect(x).toBeGreaterThanOrEqual(floor.x + 14);
          expect(y).toBeLessThanOrEqual(floor.y + floor.h - 14);
          inside ||= cover.some((c) => x > c.x && x < c.x + c.w && y > c.y && y < c.y + c.h);
        });
        const end = { x: world.player.x, y: world.player.y };
        expect(bodyFits(end, 14, world.arena), `${def.id} ${n}`).toBe(true);
        // It was clear by itself, not pushed clear in the step after.
        play(world, 1);
        expect([world.player.x, world.player.y]).toEqual([end.x, end.y]);
        if (inside) through += 1;
      }
    }
    expect(through).toBeGreaterThan(30);
  });

  it('are stopped by cover once they are offline, and by a dash begun before that they are not', () => {
    const wall = [{ x: 260, y: 400, w: 60, h: 100 }];
    const world = roomWith(slip, wall);
    world.player.armour.offline.legs = true;
    dash(world);
    expect(world.player.x).toBeCloseTo(260 - 14, 6);

    const hit = roomWith(slip, wall);
    step(hit, { ...east, dash: true });
    play(hit, 5);
    hit.player.armour.offline.legs = true;
    play(hit, 6);
    expect(bodyFits(hit.player, 14, hit.arena)).toBe(true);
    expect(hit.player.x).toBeCloseTo(370, 6);
  });

  it('are pushed clear in the next step when the end of a dash is no longer free', () => {
    const world = roomWith(slip);
    step(world, { ...east, dash: true });
    // As when a door is gone through part way, or the debug panel moves a block.
    world.room.cover = [{ x: 330, y: 400, w: 80, h: 100 }];
    rebuildArena(world);
    play(world, 12);
    expect(bodyFits(world.player, 14, world.arena)).toBe(true);
  });
});
