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

/** Equips the part shown in `slot`, browsing to the first one on the floor for it, then leaves. */
function fit(world: World, slot: SlotName): void {
  if (world.refit?.selected !== slot) press(world, { pickSlot: slot });
  if (world.refit?.salvageId === null) press(world, { browse: 1 });
  press(world, { confirm: true });
  leave(world);
}

/** Leaves the bay, and lets it close. */
function leave(world: World): void {
  press(world, { leave: true });
  for (let i = 0; i < 600 && world.refit; i++) press(world, {});
}

/** A greedy build: it draws 15 power, more than the fission core's 14. */
function heavy(world: World): void {
  Object.assign(world.player.build, {
    core: 'overclocked-core',
    leftArm: 'charge-lance',
    rightArm: 'rotary-cannon',
    head: 'scanner',
    back: 'aegis-projector',
  });
}

describe('the refit bay', () => {
  it('opens on E over a part, once the step is over, and not out of reach', () => {
    const world = withPart('scattergun');
    press(world, { moveX: 1, interact: true });
    expect(world.refit).toEqual({
      selected: 'leftArm',
      salvageId: 0,
      age: 0,
      closing: null,
      asked: null,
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
    const open = 30;
    for (let i = 0; i < open; i++) {
      press(world, { moveX: 1, aimAt: { x: 0, y: 0 }, fire: true, dash: true, ability: true });
    }
    press(world, { leave: true });
    while (world.refit) press(world, { moveX: 1, fire: true });
    expect(still()).toBe(before);
    expect({ x: world.player.x, y: world.player.y }).toEqual(at);
    expect(world.tick).toBe(tick + open + 1 + closingSteps(world.tuning.refit));
  });

  it('browses the fitted part, then every part of its kind in the room, and round again', () => {
    const world = withPart('scattergun');
    // Out of reach of E, but in the room.
    dropPart(world.floor, 'beam-cutter', { x: 60, y: 60 }, false, world.tuning.salvage);
    dropPart(world.floor, 'scanner', { x: 60, y: 90 }, false, world.tuning.salvage);
    press(world, { interact: true });
    const shown = () => world.refit?.salvageId;
    const seen = [shown()];
    for (let i = 0; i < 3; i++) {
      press(world, { browse: 1 });
      seen.push(shown());
    }
    expect(seen).toEqual([0, 1, null, 0]);
    press(world, { browse: -1 });
    expect(shown()).toBeNull();
    // Browsing changes nothing on the mech.
    expect(world.player.build.leftArm).toBe('autocannon');
  });

  it('picks slots by name or one at a time, showing the fitted part or, if empty, the first for it', () => {
    const world = withPart('scanner');
    press(world, { interact: true });
    expect(world.refit).toMatchObject({ selected: 'head', salvageId: 0 });
    press(world, { pickSlot: 'leftArm' });
    expect(world.refit).toMatchObject({ selected: 'leftArm', salvageId: null });
    press(world, { pickSlot: 'head' });
    expect(world.refit).toMatchObject({ selected: 'head', salvageId: 0 });
    press(world, { slotStep: 1 });
    expect(world.refit).toMatchObject({ selected: 'back', salvageId: null });
    press(world, { slotStep: 1 });
    expect(world.refit?.selected).toBe('core');
    press(world, { slotStep: -1 });
    expect(world.refit?.selected).toBe('back');
  });

  it('shows the next part when the slot already picked is picked again', () => {
    const world = withPart('scattergun');
    press(world, { interact: true });
    press(world, { pickSlot: 'leftArm' });
    expect(world.refit?.salvageId).toBeNull();
    press(world, { pickSlot: 'leftArm' });
    expect(world.refit?.salvageId).toBe(0);
    expect(world.player.build.leftArm).toBe('autocannon');
  });

  it('equips the part shown, drops the one it replaced where you stand, and stays open', () => {
    const world = withPart('scattergun');
    press(world, { interact: true });
    press(world, { confirm: true });
    expect(world.player.build.leftArm).toBe('scattergun');
    const { x, y } = world.player;
    expect(world.floor.items).toEqual([{ id: 1, partId: 'autocannon', x, y, offline: false }]);
    // It now shows the part it fitted, and the old one is next in the list.
    expect(world.refit).toMatchObject({ selected: 'leftArm', salvageId: null, closing: null });
    expect(world.tally.partsFitted).toBe(1);
    press(world, { confirm: true });
    expect(world.tally.partsFitted).toBe(1);
    press(world, { browse: 1 });
    press(world, { confirm: true });
    expect(world.player.build.leftArm).toBe('autocannon');
    expect(world.tally.partsFitted).toBe(2);
  });

  it('has an arm just fitted fire at once, and not wait out the reload of the last one', () => {
    const world = withPart('autocannon');
    world.player.build.leftArm = 'siege-mortar';
    press(world, { fire: true });
    expect(world.tally.armShots.leftArm).toBe(1);
    expect(world.player.weapon.guns.leftArm.reload).toBeGreaterThan(30);
    press(world, { interact: true });
    fit(world, 'leftArm');
    press(world, { fire: true });
    expect(world.tally.armShots.leftArm).toBe(2);
  });

  it('drops nothing when the slot was empty', () => {
    const world = withPart('scanner');
    press(world, { interact: true });
    fit(world, 'head');
    expect(world.player.build.head).toBe('scanner');
    expect(world.floor.items).toEqual([]);
  });

  it('takes a part out onto the floor, but never the core or legs', () => {
    const world = withPart('scattergun');
    press(world, { interact: true });
    // The part shown is the one from the floor, and that is not fitted.
    press(world, { remove: true });
    expect(world.player.build.leftArm).toBe('autocannon');
    press(world, { browse: 1 });
    press(world, { remove: true });
    expect(world.player.build.leftArm).toBeNull();
    expect(world.floor.items.map((item) => item.partId)).toEqual(['scattergun', 'autocannon']);
    // It shows the part it took out, so Enter puts it back.
    expect(world.refit?.salvageId).toBe(1);
    press(world, { confirm: true });
    expect(world.player.build.leftArm).toBe('autocannon');
    for (const slot of ['core', 'legs'] as const) {
      press(world, { pickSlot: slot });
      press(world, { remove: true });
      expect(world.player.build[slot]).not.toBeNull();
    }
  });

  it('refuses a part the core cannot power, and stays open', () => {
    const tight = withPart('fission-core');
    heavy(tight);
    press(tight, { interact: true });
    press(tight, { confirm: true });
    expect(tight.refit).toMatchObject({ selected: 'core', salvageId: 0, closing: null });
    expect(tight.player.build.core).toBe('overclocked-core');
    expect(tight.tally.partsFitted).toBe(0);
  });

  it('leaves on Esc or E, closing over the zoom out, with the part still on the floor', () => {
    for (const keys of [{ leave: true }, { interact: true }]) {
      const world = withPart('scattergun');
      press(world, { interact: true });
      const steps = closingSteps(world.tuning.refit);
      for (let i = 0; i < steps; i++) press(world, {});
      press(world, keys);
      expect(world.refit?.closing).toBe(0);
      // Nothing can be changed during these steps.
      for (let i = 0; i < steps - 1; i++) press(world, { confirm: true, pickSlot: 'rightArm' });
      expect(world.refit).not.toBeNull();
      press(world, {});
      expect(world.refit).toBeNull();
      expect(world.player.build.leftArm).toBe('autocannon');
      expect(world.floor.items.map((item) => item.partId)).toEqual(['scattergun']);
    }
  });

  it('gives play back sooner when left before it was fully open', () => {
    const world = withPart('scattergun');
    press(world, { interact: true });
    for (let i = 0; i < 4; i++) press(world, {});
    press(world, { leave: true });
    let steps = 0;
    while (world.refit && steps < 100) {
      press(world, {});
      steps += 1;
    }
    // Opened for five steps, counting the one that asked to leave.
    expect(steps).toBe(5);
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
    // Taken out and put back, it is still offline: a refit is not a repair.
    press(world, { interact: true });
    expect(world.refit).toBeNull();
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
   * every 150 steps on whatever is at your feet, then Enter, then a pick of
   * each slot in turn, a browse, Enter again, and Esc. Every Husk drops a
   * part, and the panel's button drops one every 300 steps.
   */
  function play(seed: number): World {
    const world = makeWorld(seed);
    world.tuning.refit.zoomMs = 300;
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
        confirm: i % 150 === 1 || i % 150 === 4,
        pickSlot: i % 150 === 2 ? slots[Math.floor(i / 150) % slots.length]! : null,
        browse: i % 150 === 3 ? 1 : 0,
        leave: i % 150 === 5,
      };
      step(world, input);
    }
    return world;
  }

  it('replays exactly the same from the same seed and inputs', () => {
    // A seed whose parts, now that drops may carry modifiers, leave something to kill with.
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
