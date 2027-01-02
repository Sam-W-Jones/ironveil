import { describe, expect, it } from 'vitest';
import type { Build } from '../../src/sim/build';
import { spawnBullet } from '../../src/sim/bullets';
import type { Enemy } from '../../src/sim/enemies';
import { makerOf } from '../../src/sim/makers';
import { NO_INPUT } from '../../src/sim/player';
import { addEnemy } from '../../src/sim/spawning';
import { enemyContext, statsOf, step, type World } from '../../src/sim/world';
import { addTarget, fitted, hold, rest, right } from './shootingRange';

/** What each pair in src/data/couplings.json does together, as its line says. */

function range(parts: Partial<Build>): World {
  const world = fitted({ head: null, back: null, leftArm: null, rightArm: null, ...parts });
  world.arena = { ...world.arena, cover: [] };
  return world;
}

const held = (world: World): string[] => statsOf(world).couplings.map(({ def }) => def.id);

describe('couplings', () => {
  it('hold while both parts are fitted and working, whatever has been made of them', () => {
    expect(held(range({ leftArm: 'arc-blade', rightArm: 'charge-lance' }))).toEqual(['longedge']);
    expect(held(range({ leftArm: 'charge-lance', rightArm: 'arc-blade' }))).toEqual(['longedge']);
    expect(held(range({ leftArm: 'arc-blade' }))).toEqual([]);
    const made = range({ leftArm: 'rotary-cannon+cool', back: 'razor-fins+quick^fan' });
    expect(held(made)).toEqual(['hotstart']);
    made.player.armour.offline.back = true;
    expect(held(made)).toEqual([]);
  });

  it('are found the first time one holds, and are kept', () => {
    const world = range({ leftArm: 'arc-blade', rightArm: 'charge-lance' });
    rest(world, 1);
    expect(world.tally.couplingsOf).toEqual({ longedge: 1 });
  });

  it('need two of a part that goes with itself', () => {
    expect(held(range({ leftArm: 'beam-cutter' }))).toEqual([]);
    expect(held(range({ leftArm: 'beam-cutter', rightArm: 'beam-cutter' }))).toEqual(['crosscut']);
  });
});

describe('Long edge', () => {
  const waves = ({ playerBullets: store }: World): number =>
    Array.from({ length: store.count }, (_, i) => makerOf(store, i)).filter((m) => m === 'wave')
      .length;

  it('throws the rifle’s shot off the blade as a wave, in the step you press', () => {
    const world = range({ leftArm: 'arc-blade', rightArm: 'charge-lance' });
    const near = addTarget(world, 60, 5000);
    const far = addTarget(world, 400, 5000);
    hold(world, 1);
    expect([world.tally.sweeps, waves(world), world.field.beams.length]).toEqual([1, 1, 0]);
    // The rifle has fired, for all that it shows, and waits for its coil.
    expect(world.tally.armShots.rightArm).toBe(1);
    expect(world.player.weapon.guns.rightArm.reload).toBeGreaterThan(50);
    rest(world, 60);
    expect(near.harm).toBe(6 + 12);
    expect(far.harm).toBe(12);
  });

  it('held, throws one with each cut the rifle is ready for: every other', () => {
    const world = range({ leftArm: 'arc-blade', rightArm: 'charge-lance' });
    for (let k = 0; k < 300; k++) {
      world.player.weapon.heat.value = 0;
      hold(world, 1);
    }
    expect(world.tally.sweeps).toBe(8);
    expect(world.tally.moments.edge).toBe(4);
    expect(world.tally.armShots.rightArm).toBe(4);
  });

  it('bursts where the rifle’s beam would, and is wider after a dash that makes it ready', () => {
    const thunder = range({ leftArm: 'arc-blade', rightArm: 'charge-lance^thunderhead' });
    const first = addTarget(thunder, 200, 5000);
    const behind = addTarget(thunder, 420, 5000);
    hold(thunder, 1);
    rest(thunder, 30);
    expect(first.harm).toBeGreaterThan(6);
    expect(behind.harm).toBeLessThan(6);
    const quick = range({ leftArm: 'arc-blade', rightArm: 'charge-lance^quickdraw' });
    hold(quick, 1);
    const [plain] = quick.playerBullets.radius;
    rest(quick, 38);
    step(quick, { ...right(quick, false), dash: true, moveY: 1 });
    hold(quick, 1);
    expect(quick.playerBullets.radius[quick.playerBullets.count - 1]).toBeGreaterThan(plain * 1.3);
  });

  it('leaves the rifle its own trigger once the blade is gone, or strikes by itself', () => {
    const world = range({ leftArm: 'arc-blade', rightArm: 'charge-lance' });
    world.player.armour.offline.leftArm = true;
    hold(world, 1);
    expect(world.field.beams).toHaveLength(1);
    const near = range({ leftArm: 'arc-blade', rightArm: 'charge-lance', head: 'near-sight' });
    addTarget(near, 300, 5000);
    hold(near, 1);
    expect(near.field.beams).toHaveLength(1);
  });
});

describe('Forward post', () => {
  it('drops the shells on what the drone shoots at, wherever you point', () => {
    const world = range({ leftArm: 'spotter-drone', rightArm: 'siege-mortar' });
    const above = addTarget(world, 0, 5000, -170);
    for (let i = 0; i < 200 && world.shells.length === 0; i++) hold(world, 1);
    expect(world.shells[0].y1).toBeCloseTo(above.y, -1);
  });
});

describe('Discus', () => {
  it('throws the raised shield at what a strike hits, and it comes back', () => {
    const world = range({ leftArm: 'bulwark-shield', rightArm: 'arc-blade' });
    addTarget(world, 60, 5000);
    const beyond = addTarget(world, 190, 5000);
    const raised = { ...right(world, false), guard: true };
    for (let i = 0; i < 20; i++) step(world, raised);
    for (let i = 0; i < 12; i++) step(world, right(world, true));
    expect(world.tally.moments.throw).toBe(1);
    expect(world.player.gear.disc).toBe('leftArm');
    expect(world.player.weapon.guns.leftArm.up).toBe(false);
    rest(world, 150);
    expect(beyond.harm).toBeGreaterThan(0);
    expect(world.player.gear.disc).toBeNull();
    expect(world.tally.moments.catch).toBe(1);
  });
});

describe('Cross-cut', () => {
  it('burns half as hot again where the two beams cross', () => {
    const harm = (distance: number): number => {
      const world = range({ leftArm: 'beam-cutter', rightArm: 'beam-cutter' });
      const target = addTarget(world, distance, 5000);
      hold(world, 60);
      return target.harm;
    };
    // They cross where you point, which is 200 px away.
    expect(harm(200) / harm(120)).toBeGreaterThan(1.4);
    expect(harm(200) / harm(120)).toBeLessThan(1.6);
  });
});

describe('Cross-cut, where something is in the way', () => {
  /** What two cutters do in a second to a target where they cross, and what one that is not there loses. */
  function burn(set: (world: World, target: Enemy) => void): number {
    const world = range({ leftArm: 'beam-cutter', rightArm: 'beam-cutter' });
    const target = addTarget(world, 200, 5000);
    set(world, target);
    hold(world, 60);
    return target.harm;
  }

  it('burns nothing behind cover, or behind a plate', () => {
    expect(burn(() => {})).toBeGreaterThan(0);
    const behind = burn((world, { x, y }) => {
      const cover = [{ x: x - 60, y: y - 60, w: 20, h: 120 }];
      world.arena = { ...world.arena, cover };
    });
    const plated = burn((world, target) => {
      const { plate } = [...world.content.enemies.values()].find((def) => def.plate)!;
      Object.assign(target, { def: { ...target.def, plate }, facing: Math.PI });
    });
    expect([behind, plated]).toEqual([0, 0]);
  });

  it('burns the one health of a pair once, though both stand in it', () => {
    const world = range({ leftArm: 'beam-cutter', rightArm: 'beam-cutter' });
    addEnemy(world.spawner, 'twain', world.enemies, enemyContext(world));
    const [one, two] = world.enemies as [Enemy, Enemy];
    const { x, y } = world.player;
    const harmWith = (aside: number): number => {
      const before = one.harm;
      for (let k = 0; k < 60; k++) {
        for (const each of [one, two]) Object.assign(each, { idle: -1e9, age: 1e5 });
        Object.assign(one, { x: x + 200, y: y - 20, prevX: x + 200, prevY: y - 20 });
        Object.assign(two, { x: x + 200, y: y + aside, prevX: x + 200, prevY: y + aside });
        world.player.weapon.heat.value = 0;
        hold(world, 1);
      }
      expect(two.harm).toBe(one.harm);
      return one.harm - before;
    };
    const alone = harmWith(-300);
    expect(harmWith(20)).toBeCloseTo(alone, -1);
  });
});

describe('Hot start', () => {
  it('has the barrels at full speed at once when you vent', () => {
    const world = range({ leftArm: 'rotary-cannon', back: 'razor-fins' });
    world.player.weapon.heat.value = 50;
    step(world, { ...right(world, true), ability: true });
    hold(world, 1);
    expect(world.player.weapon.guns.leftArm.spin).toBeGreaterThan(0.95);
    expect(world.tally.moments.hotStart).toBe(1);
  });
});

describe('Roll call', () => {
  it('sends the second volley from every place you have dashed from', () => {
    const world = range({ leftArm: 'echo-carbine', back: 'vector-jets' });
    const from: number[] = [];
    for (let k = 0; k < 2; k++) {
      from.push(world.player.x);
      step(world, { ...NO_INPUT, moveX: -1, dash: true });
      for (let i = 0; i < 30; i++) step(world, { ...NO_INPUT, moveX: -1 });
    }
    hold(world, 1);
    expect(world.echoes.length).toBeGreaterThan(0);
    const places = new Set(world.echoes.map(({ muzzle }) => Math.round(muzzle.x)));
    expect([...places]).toEqual(from.map(Math.round));
  });
});

describe('Reprisal', () => {
  it('sends missiles at whoever fired the hit your shield takes', () => {
    const world = range({ leftArm: 'missile-pod', back: 'aegis-projector' });
    const target = addTarget(world, 240, 5000);
    step(world, { ...NO_INPUT, ability: true });
    spawnBullet(world.enemyBullets, world.player.x + 40, world.player.y, Math.PI, 180, 4);
    rest(world, 20);
    expect(world.tally.moments.reprisal).toBe(1);
    expect(world.playerBullets.count).toBe(3);
    rest(world, 120);
    expect(target.harm).toBeGreaterThan(0);
  });
});
