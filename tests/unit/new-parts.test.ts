import { describe, expect, it } from 'vitest';
import type { PartDef } from '../../src/data/schemas';
import { abilitiesOf } from '../../src/sim/abilities';
import { aegisCharge } from '../../src/sim/aegis';
import { spawnBullet } from '../../src/sim/bullets';
import { fitPart, type Build } from '../../src/sim/build';
import { dashCharge, dashesLeft, nextCharge } from '../../src/sim/dash';
import { isOverheated } from '../../src/sim/heat';
import { NO_INPUT } from '../../src/sim/player';
import { isPlayerInvulnerable, statsOf, step, type World } from '../../src/sim/world';
import { addTarget, fitted, hold, rest, right } from './shootingRange';

/** The cores, legs, heads and backs of Phase 4: each working, and each offline. */

const partOf = <S extends PartDef['slot']>(world: World, id: string, slot: S) => {
  const part = world.content.parts.get(id);
  if (part?.slot !== slot) throw new Error(`no ${slot} "${id}"`);
  return part as Extract<PartDef, { slot: S }>;
};
const stepsOf = (ms: number): number => Math.ceil((ms / 1000) * 60);

describe('the cores', () => {
  it('each give up something the others have', () => {
    const world = fitted({});
    const cores = [...world.content.parts.values()].filter(
      (part): part is Extract<typeof part, { slot: 'core' }> =>
        part.slot === 'core' && !part.base && !part.strange,
    );
    expect(cores).toHaveLength(6);
    /** Everything better in more, so weight, heat load, the wait and exposure count the other way. */
    const merits = (core: (typeof cores)[number]) => [
      ...[core.pips, core.powerSupply, core.heatCapacity - core.heatLoad, core.coolRate],
      ...[-core.weight, -core.coolDelayMs, -core.exposure],
    ];
    for (const one of cores) {
      for (const other of cores) {
        if (one === other) continue;
        const better = merits(one).some((merit, i) => merit > merits(other)[i]!);
        expect(better, `${one.id} against ${other.id}`).toBe(true);
      }
    }
  });

  it('cool while firing with no delay, and only after it with one', () => {
    /** The heat after ten shots of an autocannon in a row. */
    const heatAfter = (core: string): number => {
      const world = fitted({ core });
      while (world.tally.shots < 10) hold(world, 1);
      return world.player.weapon.heat.value;
    };
    expect(heatAfter('fission-core')).toBe(40);
    // It cools more than the gun adds, so ten shots leave it cold.
    expect(heatAfter('cold-core')).toBeLessThan(10);
    expect(heatAfter('skirmish-core')).toBeLessThan(25);
  });

  it('take as many hits as they have pips before a part is lost', () => {
    for (const [core, pips] of [
      ['bastion-core', 5],
      ['skirmish-core', 2],
    ] as const) {
      const world = fitted({ core });
      let hits = 0;
      for (let i = 0; i < 2000 && world.tally.partsLost === 0; i++) {
        const { x, y } = world.player;
        if (world.enemyBullets.count === 0) spawnBullet(world.enemyBullets, x, y, 0, 0, 5);
        step(world, NO_INPUT);
        hits = world.tally.playerHits;
      }
      expect(hits, core).toBe(pips + 1);
    }
  });
});

describe('dash charges', () => {
  /** The steps on which a dash began, with the key pressed every step. */
  function dashes(parts: Partial<Build>, steps: number): number[] {
    const world = fitted(parts);
    const starts: number[] = [];
    for (let i = 0; i < steps; i++) {
      const { dashes: before } = world.tally;
      step(world, { ...NO_INPUT, dash: true, moveX: i % 2 ? 1 : -1 });
      if (world.tally.dashes > before) starts.push(i);
    }
    return starts;
  }

  it('let sprint legs dash three times running, then once for each that comes back', () => {
    const world = fitted({ legs: 'sprint-legs' });
    const { dash } = partOf(world, 'sprint-legs', 'legs');
    const gap = stepsOf(dash.durationMs + world.tuning.parts.dashGapMs);
    const wait = stepsOf(dash.cooldownMs);
    expect(dash.charges).toBe(3);
    expect(dashes({ legs: 'sprint-legs' }, 3 * wait + 1)).toEqual([
      ...[0, gap, 2 * gap],
      ...[wait, 2 * wait, 3 * wait],
    ]);
  });

  it('gain one from vector jets, whatever the legs', () => {
    const wait = stepsOf(900);
    expect(dashes({}, wait + 1)).toEqual([0, wait]);
    const twice = dashes({ back: 'vector-jets' }, wait + 1);
    expect(twice).toHaveLength(3);
    // 180 ms is 10.8 steps, and the gap 1.8.
    expect(twice).toEqual([0, 13, wait]);
    expect(dashes({ legs: 'sprint-legs', back: 'vector-jets' }, 60)).toHaveLength(4);
  });

  it('say how many are left, and how soon the next is back', () => {
    const world = fitted({ back: 'vector-jets' });
    const { player } = world;
    const { dash: settings } = statsOf(world);
    const shown = () => [
      dashesLeft(player.dash, settings),
      dashCharge(player.dash, settings),
      nextCharge(player.dash, settings),
    ];
    expect(shown()).toEqual([2, 1, 1]);
    step(world, { ...NO_INPUT, dash: true });
    expect(shown()).toEqual([1, 1, expect.closeTo(1 / 54)]);
    rest(world, 14);
    step(world, { ...NO_INPUT, dash: true });
    expect(shown()).toEqual([0, expect.closeTo(16 / 54), expect.closeTo(16 / 54)]);
    rest(world, 200);
    expect(shown()).toEqual([2, 1, 1]);
  });

  it('go with offline jets, and come back slower on offline legs', () => {
    const world = fitted({ back: 'vector-jets' });
    world.player.armour.offline.back = true;
    expect(statsOf(world).dash.charges).toBe(1);
    world.player.armour.offline.legs = true;
    expect(statsOf(world).dash.cooldownMs).toBe(900 * world.tuning.offline.legsCooldownScale);
  });
});

describe('the legs', () => {
  const load = { leftArm: 'siege-mortar', rightArm: 'siege-mortar', core: 'overclocked-core' };

  it('are slowed by weight, but for quad legs', () => {
    const quad = statsOf(fitted({ ...load, legs: 'quad-legs' }));
    expect(quad.budget.weight).toBeGreaterThan(quad.budget.carry);
    expect(quad.speedShare).toBe(1);
    expect(quad.player.moveSpeed).toBe(195);
    expect(quad.dash.distance).toBe(130);
    expect(statsOf(fitted({ ...load, legs: 'biped-legs' })).speedShare).toBeLessThan(1);
    expect(statsOf(fitted({ ...load, legs: 'siege-legs' })).speedShare).toBe(1);
  });

  it('shield only the start of the dash on quad legs, and all of it on biped legs', () => {
    // A bullet at rest that many pixels along the dash. The dash goes 130 px in 200 ms, and quad legs
    // are safe for the first 100 of those.
    for (const [legs, along, hits] of [
      ['quad-legs', 30, 0],
      ['quad-legs', 120, 1],
      ['biped-legs', 30, 0],
      ['biped-legs', 120, 0],
    ] as const) {
      const world = fitted({ legs });
      const { x, y } = world.player;
      spawnBullet(world.enemyBullets, x + along, y, 0, 0, 5);
      step(world, { ...NO_INPUT, dash: true, moveX: 1 });
      rest(world, 20);
      expect(world.tally.playerHits, `${legs} at ${along}`).toBe(hits);
    }
  });

  it('offline, quad legs walk slower like any others', () => {
    const world = fitted({ legs: 'quad-legs' });
    world.player.armour.offline.legs = true;
    const { legsSpeedShare } = world.tuning.offline;
    expect(statsOf(world).player.moveSpeed).toBeCloseTo(195 * legsSpeedShare);
  });
});

describe('the tracker', () => {
  /** How far from its straight path one autocannon bullet is after half a second. */
  function drift(world: World): number {
    addTarget(world, 300, 1000, 120);
    step(world, right(world, true));
    const { playerBullets: shots } = world;
    const heading = Math.atan2(shots.vy[0], shots.vx[0]);
    rest(world, 15);
    return Math.atan2(shots.vy[0], shots.vx[0]) - heading;
  }

  it("bends every gun's bullets toward enemies, by its degrees a second", () => {
    expect(drift(fitted({}))).toBe(0);
    const world = fitted({ head: 'tracker' });
    const { homing } = statsOf(world);
    expect(homing).toBe(60);
    // Below the bullet's path, so it turns clockwise: 15 steps are a quarter of a second.
    expect((drift(world) * 180) / Math.PI).toBeCloseTo(homing / 4);
  });

  it('adds to missiles, and leaves shells and the pattern itself alone', () => {
    const world = fitted({ head: 'tracker', leftArm: 'missile-pod', rightArm: 'siege-mortar' });
    addTarget(world, 200, 1000);
    step(world, right(world, true));
    const turn = (world.playerBullets.homing[0] * 60 * 180) / Math.PI;
    expect(turn).toBeCloseTo(200 + 60);
    expect(world.content.patterns.get('missile-pod')!.homing).toBe(200);
    expect(world.shells).toHaveLength(1);
  });

  it('offline, does nothing', () => {
    const world = fitted({ head: 'tracker' });
    world.player.armour.offline.head = true;
    expect(drift(world)).toBe(0);
  });
});

describe('the coolant head', () => {
  /** The heat before and after one kill, with the gun this hot. */
  function kill(world: World, value: number): [number, number] {
    const target = addTarget(world, 150);
    world.player.weapon.heat.value = value;
    world.player.weapon.heat.sinceShot = 0;
    target.harm = 10;
    step(world, NO_INPUT);
    expect(world.tally.kills).toBe(1);
    return [value, world.player.weapon.heat.value];
  }

  it('takes heat off for a kill, down to the heat load and no further', () => {
    const [before, after] = kill(fitted({ head: 'coolant-head' }), 70);
    expect(before - after).toBe(20);
    const loaded = fitted({ head: 'coolant-head', rightArm: 'scattergun' });
    expect(kill(loaded, 15)[1]).toBe(8);
  });

  it('shortens an overheat by as much', () => {
    const world = fitted({ head: 'coolant-head' });
    world.player.weapon.heat.lockAge = 0;
    kill(world, 100);
    // 20 of 100 is a fifth of the lockout's 90 steps, and one step has passed.
    expect(world.player.weapon.heat.lockAge).toBe(1 + 18);
  });

  it('offline, takes none', () => {
    const world = fitted({ head: 'coolant-head' });
    world.player.armour.offline.head = true;
    expect(kill(world, 70)).toEqual([70, 70]);
  });
});

describe('the razor fins', () => {
  const vent = (world: World): void => step(world, { ...NO_INPUT, ability: true });

  it('let out all the heat, and hurt what is near by the share there was', () => {
    for (const share of [1, 0.5]) {
      const world = fitted({ back: 'razor-fins' });
      const { radius, fullDamage } = statsOf(world).backs.back.vent!;
      const near = addTarget(world, radius, 1000);
      const far = addTarget(world, radius + 20, 1000);
      world.player.weapon.heat.value = 99.9 * share;
      world.player.weapon.heat.sinceShot = 0;
      vent(world);
      expect(world.player.weapon.heat.value).toBe(0);
      expect(near.harm).toBe(Math.round(fullDamage * share));
      expect(far.harm).toBe(0);
      expect(world.tally.vents).toBe(1);
      expect(world.player.backs.back.vent).toMatchObject({
        age: 0,
        share: expect.closeTo(share, 2),
      });
    }
  });

  it('end an overheat, so the guns fire again at once', () => {
    const world = fitted({ back: 'razor-fins' });
    while (!isOverheated(world.player.weapon.heat)) hold(world, 1);
    vent(world);
    expect(isOverheated(world.player.weapon.heat)).toBe(false);
    const { shots } = world.tally;
    hold(world, 8);
    expect(world.tally.shots).toBeGreaterThan(shots);
  });

  it('do nothing with no heat to let out, and nothing again until they recharge', () => {
    const world = fitted({ back: 'razor-fins' });
    vent(world);
    expect(world.tally.vents).toBe(0);
    expect(abilitiesOf(world.player, statsOf(world))[0]).toMatchObject({ kind: 'vent', charge: 1 });
    hold(world, 10);
    vent(world);
    hold(world, 10);
    vent(world);
    expect(world.tally.vents).toBe(1);
    expect(abilitiesOf(world.player, statsOf(world))[0].charge).toBeLessThan(0.1);
    rest(world, stepsOf(9000));
    hold(world, 10);
    vent(world);
    expect(world.tally.vents).toBe(2);
  });

  it('count what they kill, and offline do nothing', () => {
    const world = fitted({ back: 'razor-fins' });
    addTarget(world, 80, 5);
    hold(world, 1);
    world.player.weapon.heat.value = 60;
    vent(world);
    expect(world.tally.kills).toBe(1);
    const broken = fitted({ back: 'razor-fins' });
    broken.player.armour.offline.back = true;
    hold(broken, 10);
    const { value } = broken.player.weapon.heat;
    vent(broken);
    expect(broken.tally.vents).toBe(0);
    expect(broken.player.weapon.heat.value).toBe(value);
  });
});

describe('the aegis projector', () => {
  const raise = (world: World): void => step(world, { ...NO_INPUT, ability: true });
  /** An enemy bullet on the mech that does this much damage. */
  const hit = (world: World, damage = 1): void => {
    const { x, y } = world.player;
    const traits = { damage, range: Infinity, pierce: 0 };
    spawnBullet(world.enemyBullets, x, y, 0, 0, 5, traits);
  };

  it('takes one hit whole, however hard, and keeps the rest of a burst off for a moment', () => {
    const world = fitted({ back: 'aegis-projector' });
    raise(world);
    expect(world.player.backs.back.aegis.up).toBe(0);
    expect(abilitiesOf(world.player, statsOf(world))[0]).toEqual({
      slot: 'back',
      kind: 'aegis',
      charge: 0,
      active: true,
    });
    hit(world, 3);
    step(world, NO_INPUT);
    expect(world.tally).toMatchObject({ aegisRaised: 1, aegisBroken: 1, playerHits: 0 });
    expect(world.player.armour.lost).toBe(0);
    expect(world.player.backs.back.aegis).toMatchObject({ up: null, broken: true });
    expect(isPlayerInvulnerable(world)).toBe(true);
    hit(world);
    rest(world, stepsOf(500) - 2);
    expect(world.tally.playerHits).toBe(0);
    rest(world, 3);
    expect(world.tally.playerHits).toBe(1);
  });

  it('falls by itself in the end, with no grace, and recharges from then', () => {
    const world = fitted({ back: 'aegis-projector' });
    const settings = statsOf(world).backs.back.aegis!;
    raise(world);
    rest(world, stepsOf(settings.upMs) - 1);
    expect(world.player.backs.back.aegis.up).not.toBeNull();
    rest(world, 1);
    expect(world.player.backs.back.aegis).toMatchObject({ up: null, down: 0, broken: false });
    expect(isPlayerInvulnerable(world)).toBe(false);
    raise(world);
    expect(world.tally.aegisRaised).toBe(1);
    rest(world, stepsOf(settings.cooldownMs) - 2);
    expect(aegisCharge(world.player.backs.back.aegis, settings)).toBe(1);
    raise(world);
    expect(world.tally.aegisRaised).toBe(2);
  });

  it('drops the moment it goes offline', () => {
    const world = fitted({ back: 'aegis-projector' });
    raise(world);
    world.player.armour.offline.back = true;
    hit(world);
    step(world, NO_INPUT);
    expect(world.tally).toMatchObject({ aegisBroken: 0, playerHits: 1 });
    expect(abilitiesOf(world.player, statsOf(world))).toEqual([]);
  });
});

describe('a fight with the new parts', () => {
  it.each<[string, Partial<Build>]>([
    [
      'blade, shield and fins',
      { leftArm: 'arc-blade', rightArm: 'bulwark-shield', back: 'razor-fins' },
    ],
    [
      'missiles, mortar and tracker',
      { leftArm: 'missile-pod', rightArm: 'siege-mortar', head: 'tracker' },
    ],
    [
      'rotary, drone, aegis and sprint legs',
      {
        ...{ leftArm: 'rotary-cannon', rightArm: 'spotter-drone', back: 'aegis-projector' },
        ...{ legs: 'sprint-legs', head: 'coolant-head', core: 'skirmish-core' },
      },
    ],
  ])('replays exactly the same: %s', (_, parts) => {
    const play = (): World => {
      const world = fitted(parts, 5);
      world.tuning.enemies.count = 4;
      for (let i = 0; i < 1500; i++) {
        const turn = i / 80;
        step(world, {
          ...NO_INPUT,
          moveX: Math.round(Math.cos(i / 60)),
          moveY: Math.round(Math.sin(i / 60)),
          aimAt: { x: 640 + 300 * Math.cos(turn), y: 360 + 300 * Math.sin(turn) },
          fire: i % 100 < 70,
          dash: i % 40 === 0,
          ability: i % 200 === 199,
        });
      }
      return world;
    };
    const [one, two] = [play(), play()];
    const { tally, player, enemies, shells } = one;
    expect(JSON.stringify([two.tally, two.player, two.enemies, two.shells])).toBe(
      JSON.stringify([tally, player, enemies, shells]),
    );
    expect(two.rng.state).toBe(one.rng.state);
    expect(tally.enemyHits).toBeGreaterThan(0);
  });
});

describe('every part', () => {
  it('can be fitted within the power of some core, with arms to go with it', () => {
    const { content } = fitted({});
    for (const { id, slot } of content.parts.values()) {
      const fits = [...content.parts.values()].some((core) => {
        if (core.slot !== 'core') return false;
        const build: Build = { ...content.builds.get('start')!.slots, core: core.id };
        const at = slot === 'arm' ? 'rightArm' : slot;
        return build[at] === id || fitPart(build, at, id, content);
      });
      expect(fits, id).toBe(true);
    }
  });

  it('gives sane numbers to the mech, working and offline', () => {
    const { content } = fitted({});
    for (const { id, slot } of content.parts.values()) {
      const world = fitted({ [slot === 'arm' ? 'leftArm' : slot]: id });
      for (const offline of [false, true]) {
        Object.assign(world.player.armour.offline, {
          ...{ core: offline, legs: offline, leftArm: offline, head: offline, back: offline },
        });
        const text = JSON.stringify(statsOf(world), (_, value: unknown) =>
          typeof value === 'number' && !Number.isFinite(value) ? 'BAD' : value,
        );
        expect(text, id).not.toContain('BAD');
      }
    }
  });
});
