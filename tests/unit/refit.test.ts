import { describe, expect, it } from 'vitest';
import type { SlotName } from '../../src/sim/build';
import { NO_INPUT, type PlayerInput } from '../../src/sim/player';
import { closingSteps, firstPick } from '../../src/sim/refit';
import { dropPart } from '../../src/sim/salvage';
import { step, type World } from '../../src/sim/world';
import { makeWorld } from './worlds';

/** A quiet room, with nothing on the floor. */
const quiet = (seed = 1): World => makeWorld(seed, 0);

/** Takes one step with these keys, and none of the rest. */
const press = (world: World, keys: Partial<PlayerInput>): void =>
  step(world, { ...NO_INPUT, ...keys });

/** A quiet room with this part at the mech's feet. */
function withPart(partId: string, offline = false): World {
  const world = quiet();
  dropPart(world.floor, partId, world.player, offline, world.tuning.salvage);
  return world;
}

/** Picks a slot, then picks it again to fit the part there, then lets the screen close. */
function fit(world: World, slot: SlotName): void {
  press(world, { pickSlot: slot });
  press(world, { pickSlot: slot });
  for (let i = 0; i < 600 && world.refit; i++) press(world, {});
}

/** The heavy preset: it draws 13 power, more than the fission core's 10. */
function heavy(world: World): void {
  Object.assign(world.player.build, {
    core: 'overclocked-core',
    leftArm: 'charge-lance',
    rightArm: 'scattergun',
    head: 'scanner',
    back: 'pulse',
  });
}

describe('the refit screen', () => {
  it('opens on E over a part, once the step is over, and not out of reach', () => {
    const world = withPart('scattergun');
    press(world, { moveX: 1, interact: true });
    expect(world.refit).toEqual({
      salvageId: 0,
      partId: 'scattergun',
      age: 0,
      selected: 'leftArm',
      ending: null,
    });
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
    expect(world.refit?.salvageId).toBe(1);
  });

  it('first picks a slot the part fits, else the first of its kind, to show why not', () => {
    const world = quiet();
    const { build } = world.player;
    expect(firstPick(build, 'beam-cutter', world.content)).toBe('leftArm');
    build.leftArm = 'charge-lance';
    build.rightArm = 'autocannon';
    // Both arms hold a part, so the first arm it fits is the left.
    expect(firstPick(build, 'scattergun', world.content)).toBe('leftArm');
    heavy(world);
    // The fission core cannot power the heavy build, but it is a core.
    expect(firstPick(build, 'fission-core', world.content)).toBe('core');
  });

  it('holds the whole world still while it is open, closing included', () => {
    const world = makeWorld(2);
    for (let i = 0; i < 240; i++) press(world, { aimAt: { x: 640, y: 0 }, fire: true });
    expect(world.enemies.length).toBeGreaterThan(0);
    world.floor.requests = 1;
    press(world, { interact: true });
    expect(world.refit).not.toBeNull();
    const still = () => JSON.stringify([world.enemies, world.enemyBullets.x, world.rng]);
    const before = still();
    const at = { x: world.player.x, y: world.player.y };
    const tick = world.tick;
    for (let i = 0; i < 30; i++) {
      press(world, { moveX: 1, aimAt: { x: 0, y: 0 }, fire: true, dash: true, ability: true });
    }
    press(world, { leave: true });
    while (world.refit) press(world, { moveX: 1, fire: true });
    expect(still()).toBe(before);
    expect({ x: world.player.x, y: world.player.y }).toEqual(at);
    const leaving = { slot: null, replaced: null, replacedOffline: false, age: 0 };
    expect(world.tick).toBe(tick + 31 + closingSteps(leaving, world.tuning.refit));
  });

  it('picks a slot without fitting, and fits on the same pick again or on Enter', () => {
    const world = withPart('scattergun');
    press(world, { interact: true });
    press(world, { pickSlot: 'rightArm' });
    expect(world.refit?.selected).toBe('rightArm');
    expect(world.player.build.rightArm).toBeNull();
    press(world, { pickSlot: 'rightArm' });
    expect(world.player.build.rightArm).toBe('scattergun');

    const enter = withPart('scanner');
    press(enter, { interact: true });
    expect(enter.refit?.selected).toBe('head');
    press(enter, { confirm: true });
    expect(enter.player.build.head).toBe('scanner');
  });

  it('fits the part, which works, and drops the part it replaced where you stand', () => {
    const world = withPart('scattergun');
    press(world, { interact: true });
    fit(world, 'leftArm');
    expect(world.player.build.leftArm).toBe('scattergun');
    const { x, y } = world.player;
    expect(world.floor.items).toEqual([{ id: 1, partId: 'autocannon', x, y, offline: false }]);
  });

  it('stays open while the part slides on and the camera zooms out, then closes', () => {
    const world = withPart('scattergun');
    press(world, { interact: true });
    press(world, { confirm: true });
    const { ending } = world.refit ?? {};
    expect(ending).toEqual({
      slot: 'leftArm',
      replaced: 'autocannon',
      replacedOffline: false,
      age: 0,
    });
    // 450 ms of sliding and 300 ms of zoom: 45 steps.
    const steps = closingSteps(ending!, world.tuning.refit);
    expect(steps).toBe(45);
    // Nothing more can be picked, fitted or left while it closes.
    for (let i = 1; i < steps; i++)
      press(world, { pickSlot: 'rightArm', confirm: true, leave: true });
    expect(world.refit).not.toBeNull();
    expect(world.player.build.rightArm).toBeNull();
    press(world, {});
    expect(world.refit).toBeNull();
  });

  it('drops nothing when the slot was empty', () => {
    const world = withPart('scanner');
    press(world, { interact: true });
    fit(world, 'head');
    expect(world.player.build.head).toBe('scanner');
    expect(world.floor.items).toEqual([]);
  });

  it('refuses a slot of the wrong kind, or a part the core cannot power, and stays open', () => {
    const world = withPart('scanner');
    press(world, { interact: true });
    press(world, { pickSlot: 'back' });
    press(world, { pickSlot: 'back' });
    press(world, { confirm: true });
    expect(world.refit).toMatchObject({ selected: 'back', ending: null });
    expect(world.player.build.back).toBeNull();

    const tight = withPart('fission-core');
    heavy(tight);
    press(tight, { interact: true });
    press(tight, { confirm: true });
    expect(tight.refit).toMatchObject({ selected: 'core', ending: null });
    expect(tight.player.build.core).toBe('overclocked-core');
  });

  it('leaves on Esc, closing over the zoom out, with the part still on the floor', () => {
    const world = withPart('scattergun');
    press(world, { interact: true });
    press(world, { leave: true });
    expect(world.refit?.ending).toEqual({
      slot: null,
      replaced: null,
      replacedOffline: false,
      age: 0,
    });
    // Leaving only zooms out: 300 ms, 18 steps.
    for (let i = 0; i < 17; i++) press(world, {});
    expect(world.refit).not.toBeNull();
    press(world, {});
    expect(world.refit).toBeNull();
    expect(world.player.build.leftArm).toBe('autocannon');
    expect(world.floor.items.map((item) => item.partId)).toEqual(['scattergun']);
  });

  it('keeps an offline part offline, on the floor and when fitted again', () => {
    const world = withPart('autocannon');
    world.player.armour.offline.leftArm = true;
    press(world, { interact: true });
    fit(world, 'leftArm');
    // A working autocannon replaced the offline one, which lies on the floor.
    expect(world.player.armour.offline.leftArm).toBe(false);
    expect(world.floor.items).toMatchObject([{ partId: 'autocannon', offline: true }]);
    press(world, { interact: true });
    fit(world, 'rightArm');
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
   * every 150 steps on whatever is at your feet, then a pick of each slot
   * in turn, then Enter, then Esc in case it did not fit. Every Husk drops
   * a part, and the panel's button drops one every 300 steps.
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
        pickSlot: i % 150 === 1 ? slots[Math.floor(i / 150) % slots.length]! : null,
        confirm: i % 150 === 2,
        leave: i % 150 === 3,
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
