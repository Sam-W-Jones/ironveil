import { describe, expect, it } from 'vitest';
import { PLAIN_BULLET, spawnBullet } from '../../src/sim/bullets';
import { createEnemy } from '../../src/sim/enemies';
import { NO_INPUT, type PlayerInput } from '../../src/sim/player';
import { Rng } from '../../src/sim/rng';
import { createFloor, dropPart, rollDrop } from '../../src/sim/salvage';
import { resetRoom, step, type World } from '../../src/sim/world';
import { makeWorld } from './worlds';

/** A quiet room, with nothing on the floor. */
const quiet = (seed = 1): World => makeWorld(seed, 0);

/** Takes one step with these keys, and none of the rest. */
const press = (world: World, keys: Partial<PlayerInput>): void =>
  step(world, { ...NO_INPUT, ...keys });

describe('drops', () => {
  it('come from about 30% of kills, picked evenly from all ten parts', () => {
    const world = quiet();
    const floor = createFloor();
    const settings = { ...world.tuning.salvage, maxOnFloor: 10_000 };
    const rng = new Rng(5);
    for (let i = 0; i < 3000; i++) rollDrop(floor, { x: 0, y: 0 }, world.content, settings, rng);
    expect(floor.items.length / 3000).toBeGreaterThan(0.27);
    expect(floor.items.length / 3000).toBeLessThan(0.33);
    const counts = new Map<string, number>();
    for (const item of floor.items) counts.set(item.partId, (counts.get(item.partId) ?? 0) + 1);
    expect([...counts.keys()].sort()).toEqual([...world.content.parts.keys()].sort());
    // About 90 each.
    for (const [id, count] of counts) expect(count, id).toBeGreaterThan(55);
  });

  it('draw once a kill, and once more for the part', () => {
    const world = quiet();
    const draws = (chance: number) => {
      const rng = new Rng(9);
      const settings = { ...world.tuning.salvage, dropChance: chance };
      rollDrop(createFloor(), { x: 0, y: 0 }, world.content, settings, rng);
      return rng;
    };
    /** The generator's next number after `n` draws. */
    const after = (n: number) => {
      const twin = new Rng(9);
      for (let i = 0; i < n; i++) twin.next();
      return twin.next();
    };
    expect(draws(0).next()).toBe(after(1));
    expect(draws(1).next()).toBe(after(2));
  });

  it('land where the Husk died', () => {
    // On open floor, 240 px right of where you start.
    const world = quiet();
    world.tuning.salvage.dropChance = 1;
    world.tuning.enemies.warmupMs = 0;
    const husk = createEnemy(
      0,
      world.content.enemies.get('husk')!,
      { x: 880, y: 580 },
      0,
      world.rng,
    );
    husk.harm = husk.def.health - 1;
    world.enemies.push(husk);
    spawnBullet(world.playerBullets, 880, 580, 0, 0, 30, PLAIN_BULLET);
    step(world, NO_INPUT);
    expect(world.enemies).toEqual([]);
    expect(world.floor.items).toHaveLength(1);
    expect(world.floor.items[0]).toMatchObject({ x: husk.x, y: husk.y, offline: false });
  });

  it('never pile up past maxOnFloor: the oldest goes first', () => {
    const world = quiet();
    const settings = { ...world.tuning.salvage, maxOnFloor: 3 };
    for (let i = 0; i < 5; i++) dropPart(world.floor, 'scanner', { x: i, y: 0 }, false, settings);
    expect(world.floor.items.map((item) => item.id)).toEqual([2, 3, 4]);
  });

  it("come from the panel's button at your feet, and go when the room resets", () => {
    const world = quiet();
    world.floor.requests = 2;
    step(world, NO_INPUT);
    const { x, y } = world.player;
    expect(world.floor.items.map((item) => [item.x, item.y])).toEqual([
      [x, y],
      [x, y],
    ]);
    resetRoom(world);
    expect(world.floor.items).toEqual([]);
  });
});

describe('the refit', () => {
  /** A quiet room with this part at the mech's feet. */
  function withPart(partId: string, offline = false): World {
    const world = quiet();
    dropPart(world.floor, partId, world.player, offline, world.tuning.salvage);
    return world;
  }

  it('opens on E over a part, once the step is over, and not out of reach', () => {
    const world = withPart('scattergun');
    press(world, { moveX: 1, interact: true });
    expect(world.refit).toEqual({ salvageId: 0 });
    const far = withPart('scattergun');
    // 30 px away is past the 28 px reach.
    for (let i = 0; i < 9; i++) press(far, { moveX: 1 });
    press(far, { interact: true });
    expect(far.refit).toBeNull();
  });

  it('opens on the nearest part in reach', () => {
    const world = quiet();
    const { x, y } = world.player;
    dropPart(world.floor, 'scanner', { x: x + 20, y }, false, world.tuning.salvage);
    dropPart(world.floor, 'pulse', { x: x - 10, y }, false, world.tuning.salvage);
    press(world, { interact: true });
    expect(world.refit).toEqual({ salvageId: 1 });
  });

  it('holds the whole world still while it is open', () => {
    const world = makeWorld(2);
    for (let i = 0; i < 240; i++) press(world, { aimAt: { x: 640, y: 0 }, fire: true });
    expect(world.enemies.length).toBeGreaterThan(0);
    world.floor.requests = 1;
    press(world, { interact: true });
    expect(world.refit).not.toBeNull();
    const before = JSON.stringify([world.player, world.enemies, world.enemyBullets.x, world.rng]);
    const tick = world.tick;
    for (let i = 0; i < 60; i++) {
      press(world, { moveX: 1, aimAt: { x: 0, y: 0 }, fire: true, dash: true, ability: true });
    }
    expect(JSON.stringify([world.player, world.enemies, world.enemyBullets.x, world.rng])).toBe(
      before,
    );
    expect(world.tick).toBe(tick + 60);
  });

  it('fits the part, which works, and drops the part it replaced where you stand', () => {
    const world = withPart('scattergun');
    press(world, { interact: true });
    press(world, { fitSlot: 'leftArm' });
    expect(world.refit).toBeNull();
    expect(world.player.build.leftArm).toBe('scattergun');
    const { x, y } = world.player;
    expect(world.floor.items).toEqual([{ id: 1, partId: 'autocannon', x, y, offline: false }]);
  });

  it('drops nothing when the slot was empty', () => {
    const world = withPart('scanner');
    press(world, { interact: true });
    press(world, { fitSlot: 'head' });
    expect(world.player.build.head).toBe('scanner');
    expect(world.floor.items).toEqual([]);
  });

  it('refuses a slot of the wrong kind, or a part the core cannot power, and stays open', () => {
    const world = withPart('scanner');
    press(world, { interact: true });
    press(world, { fitSlot: 'back' });
    expect(world.refit).not.toBeNull();
    expect(world.player.build.back).toBeNull();

    // The heavy build draws 13 power: the fission core supplies only 10.
    const heavy = withPart('fission-core');
    Object.assign(heavy.player.build, {
      core: 'overclocked-core',
      leftArm: 'charge-lance',
      rightArm: 'scattergun',
      head: 'scanner',
      back: 'pulse',
    });
    press(heavy, { interact: true });
    press(heavy, { fitSlot: 'core' });
    expect(heavy.refit).not.toBeNull();
    expect(heavy.player.build.core).toBe('overclocked-core');
  });

  it('leaves on Esc, with the part still on the floor', () => {
    const world = withPart('scattergun');
    press(world, { interact: true });
    press(world, { leave: true });
    expect(world.refit).toBeNull();
    expect(world.player.build.leftArm).toBe('autocannon');
    expect(world.floor.items.map((item) => item.partId)).toEqual(['scattergun']);
  });

  it('keeps an offline part offline, on the floor and when fitted again', () => {
    const world = withPart('autocannon');
    world.player.armour.offline.leftArm = true;
    press(world, { interact: true });
    press(world, { fitSlot: 'leftArm' });
    // A working autocannon replaced the offline one, which lies on the floor.
    expect(world.player.armour.offline.leftArm).toBe(false);
    expect(world.floor.items).toMatchObject([{ partId: 'autocannon', offline: true }]);
    press(world, { interact: true });
    press(world, { fitSlot: 'rightArm' });
    expect(world.player.build.rightArm).toBe('autocannon');
    expect(world.player.armour.offline.rightArm).toBe(true);
  });

  it('cannot open while the mech is down', () => {
    const world = withPart('scanner');
    world.player.armour.downFor = 0;
    press(world, { interact: true });
    expect(world.refit).toBeNull();
  });
});

describe('a run with drops and refits', () => {
  /**
   * 2400 steps of moving, aiming round, firing, dashing and refitting: E
   * every 150 steps on whatever is at your feet, then a slot key in turn,
   * with Esc when it does not fit. Every Husk drops a part, and the panel's
   * button drops one every 300 steps.
   */
  function play(seed: number): World {
    const world = makeWorld(seed);
    world.tuning.salvage.dropChance = 1;
    world.tuning.armour.hitInvulnMs = 3000;
    const slots = ['leftArm', 'rightArm', 'head', 'back', 'legs', 'core'] as const;
    for (let i = 0; i < 2400; i++) {
      if (i % 300 === 0) world.floor.requests += 1;
      const turn = i / 90;
      const input: PlayerInput = {
        ...NO_INPUT,
        moveX: Math.round(Math.cos(i / 70)),
        moveY: Math.round(Math.sin(i / 70)),
        aimAt: { x: 640 + 500 * Math.cos(turn), y: 360 + 300 * Math.sin(turn) },
        fire: i % 200 < 150,
        dash: i % 47 === 0,
        interact: i % 150 === 0,
        fitSlot: i % 150 === 1 ? slots[Math.floor(i / 150) % slots.length]! : null,
        leave: i % 150 === 2,
      };
      step(world, input);
    }
    return world;
  }

  it('replays exactly the same from the same seed and inputs', () => {
    const one = play(4);
    const two = play(4);
    expect(one.tally.kills).toBeGreaterThan(0);
    expect(one.floor.nextId).toBeGreaterThan(8);
    expect(JSON.stringify(two.floor)).toBe(JSON.stringify(one.floor));
    expect(two.player.build).toEqual(one.player.build);
    expect(two.player.armour).toEqual(one.player.armour);
    expect([two.player.x, two.player.y]).toEqual([one.player.x, one.player.y]);
    expect(two.rng.next()).toBe(one.rng.next());
    // And the refits did something.
    expect(one.player.build).not.toEqual(one.startBuild);
  });
});
