import { describe, expect, it } from 'vitest';
import { spawnBullet } from '../../src/sim/bullets';
import { roundsIn } from '../../src/sim/rack';
import { backAs } from '../../src/sim/worn';
import { statsOf, step, type World } from '../../src/sim/world';
import { putPart, type Build } from '../../src/sim/build';
import { NO_INPUT } from '../../src/sim/player';
import { addTarget, fitted, hold, rest, right } from './shootingRange';

/** What the back parts for a kind of arm do, each as its words say. */

/** A quiet room without cover, and a mech with these parts and one arm. */
function range(parts: Partial<Build>): World {
  const world = fitted({ rightArm: null, ...parts });
  world.arena = { ...world.arena, cover: [] };
  return world;
}

const load = (world: World): number =>
  roundsIn(world, 'back', backAs(statsOf(world), 'back', 'rack')!);

/** Holds the trigger with the heat taken away, and counts the volleys. */
function volleys(world: World, steps: number): number {
  const before = world.tally.shots;
  for (let i = 0; i < steps; i++) {
    world.player.weapon.heat.value = 0;
    hold(world, 1);
  }
  return world.tally.shots - before;
}

describe('the missile rack', () => {
  it('has missile arms fire three times as fast while its rounds last', () => {
    const plain = range({ leftArm: 'missile-pod', back: null });
    const fed = range({ leftArm: 'missile-pod', back: 'missile-rack' });
    const steps = 120;
    expect(volleys(fed, steps)).toBeGreaterThanOrEqual(volleys(plain, steps) * 2.5);
    volleys(fed, 600);
    // Empty, and the trigger still held: it is only the pod.
    expect(load(fed)).toBeLessThan(1);
    const slow = volleys(fed, 240);
    expect(slow).toBe(volleys(plain, 240));
  });

  it('reloads whenever you hold your fire, and not before', () => {
    const world = range({ leftArm: 'missile-pod', back: 'missile-rack' });
    volleys(world, 500);
    const left = load(world);
    hold(world, 30);
    expect(load(world)).toBeLessThanOrEqual(left);
    rest(world, 80);
    expect(load(world)).toBeGreaterThan(left + 8);
    rest(world, 160);
    expect(load(world)).toBe(24);
  });

  it('throws most of them over your shoulders, from each side in turn', () => {
    const world = range({ leftArm: 'missile-pod', back: 'missile-rack' });
    const sides = new Set<number>();
    for (let i = 0; i < 90; i++) {
      hold(world, 1);
      for (const { kind, angle } of world.field.flares) {
        if (kind === 'launch') sides.add(Math.sign(Math.round(angle * 2)));
      }
    }
    expect([...sides].sort()).toEqual([-1, 0, 1]);
  });

  it('launches a slow one by itself with no missile arm, while an enemy is about', () => {
    const world = range({ leftArm: 'autocannon', back: 'missile-rack' });
    rest(world, 200);
    expect(world.playerBullets.count).toBe(0);
    addTarget(world, 300, 500);
    rest(world, 3);
    expect(world.playerBullets.count).toBe(1);
    rest(world, 100);
    expect(world.tally.enemyHits).toBe(1);
  });

  it('with Ripple, empties at once with Q', () => {
    const world = range({ leftArm: 'missile-pod', back: 'missile-rack^ripple' });
    step(world, right(world, false, { ability: true }));
    rest(world, 14);
    expect(world.tally.moments.launch).toBe(24);
    expect(load(world)).toBeLessThan(6);
  });

  it('with Decoys, sends every other one after enemy bullets', () => {
    const world = range({ leftArm: 'missile-pod', back: 'missile-rack^decoys' });
    const { x, y } = world.player;
    for (let k = 0; k < 6; k++) spawnBullet(world.enemyBullets, x + 200, y + 60 - k * 24, 0, 0, 5);
    hold(world, 100);
    expect(world.enemyBullets.count).toBeLessThan(4);
    // They leave your own shots alone: the rest go on as they were.
    expect(world.tally.shots).toBeGreaterThan(3);
  });
});

describe('the capacitor bank', () => {
  /** Steps until it fires by itself, with the trigger held and the heat kept down. */
  function untilItFires(world: World): number {
    for (let k = 1; k <= 400; k++) {
      world.player.weapon.heat.value = 0;
      hold(world, 1);
      if (world.field.beams.some(({ thin }) => !thin)) return k;
    }
    return Infinity;
  }

  it('takes its share of a beam arm’s shots as they fire, and when it is full fires by itself', () => {
    const world = range({ leftArm: 'beam-cutter', back: 'capacitor-bank' });
    const far = addTarget(world, 300, 900);
    const farther = addTarget(world, 420, 900, 18);
    hold(world, 1);
    expect(world.playerBullets.count).toBe(1);
    expect(world.playerBullets.damage[0]).toBeCloseTo(0.4, 6);
    // Two seconds of fire, and heard for a moment before it goes.
    expect(untilItFires(world)).toBe(131);
    expect(world.player.gear.held).toBe(true);
    rest(world, 1);
    // Wide enough for one that the thin beam would have passed.
    expect(far.harm).toBeGreaterThan(20);
    expect(farther.harm).toBe(far.harm);
    rest(world, 40);
    expect(world.field.beams).toHaveLength(0);
    // And again: what went in since it was full is not lost.
    expect(untilItFires(world)).toBeLessThan(120);
  });

  it.each(['capacitor-bank', 'capacitor-bank^overcharge', 'capacitor-bank^split'])(
    '%s: a click for each shot of a slow arm does as much as holding',
    (back) => {
      const harm = (held: number): number => {
        const world = range({ leftArm: 'charge-lance', back });
        const target = addTarget(world, 200, 1e6);
        for (let k = 0; k < 900; k++) {
          world.player.weapon.heat.value = 0;
          step(world, right(world, k % 56 < held));
        }
        return target.harm;
      };
      const all = harm(56);
      for (const held of [1, 6]) expect(harm(held) / all, `${held}`).toBeGreaterThan(0.9);
    },
  );

  it('turns only a little way with your aim while its beam stands', () => {
    const world = range({ leftArm: 'beam-cutter', back: 'capacitor-bank' });
    untilItFires(world);
    const [beam] = world.field.beams;
    const { x, y } = world.player;
    step(world, { ...NO_INPUT, aimAt: { x, y: y + 300 } });
    const turned = (beam.angle * 180) / Math.PI;
    expect(turned).toBeCloseTo(world.tuning.arms.beamTurnDeg, 6);
  });

  it('keeps what it holds for a few seconds once you stop, and then loses it', () => {
    const world = range({ leftArm: 'beam-cutter', back: 'capacitor-bank' });
    const whole = 130;
    hold(world, 60);
    rest(world, 200);
    expect(untilItFires(world)).toBeLessThan(whole - 50);
    // What is left over from that, and another second of fire, go the same way.
    hold(world, 60);
    rest(world, 250);
    expect(untilItFires(world)).toBeGreaterThan(whole);
  });

  it('does more in all than the arm alone, and takes the same share of a rifle’s beams', () => {
    const harm = (leftArm: string, back: string | null): number => {
      const world = range({ leftArm, back });
      const target = addTarget(world, 200, 1e6);
      for (let k = 0; k < 600; k++) {
        world.player.weapon.heat.value = 0;
        hold(world, 1);
      }
      return target.harm;
    };
    for (const arm of ['beam-cutter', 'charge-lance']) {
      const more = harm(arm, 'capacitor-bank') / harm(arm, null);
      expect(more, arm).toBeGreaterThan(1.5);
      expect(more, arm).toBeLessThan(2);
    }
  });

  it('cools your arms sooner with no beam arm, while you hold your fire', () => {
    const heatAfter = (back: string | null): number => {
      const world = range({ leftArm: 'autocannon', back });
      world.player.weapon.heat.value = 60;
      world.player.weapon.heat.sinceShot = 0;
      rest(world, 20);
      return world.player.weapon.heat.value;
    };
    expect(heatAfter('capacitor-bank')).toBeLessThan(heatAfter(null) - 5);
  });

  it('with Overcharge, sweeps right round, comes less often, and never overheats you for it', () => {
    const world = range({ leftArm: 'beam-cutter', back: 'capacitor-bank^overcharge' });
    const behind = addTarget(world, -250, 900);
    const ahead = addTarget(world, 250, 900);
    expect(untilItFires(world)).toBeGreaterThan(170);
    rest(world, 60);
    expect(world.player.weapon.heat.lockAge).toBeNull();
    expect(behind.harm).toBeGreaterThan(20);
    expect(ahead.harm).toBeGreaterThan(behind.harm);
  });

  it('with Split, sends a share to every enemy in reach', () => {
    const world = range({ leftArm: 'beam-cutter', back: 'capacitor-bank^split' });
    const targets = [addTarget(world, 200), addTarget(world, -200), addTarget(world, 0, 10, -180)];
    for (const target of targets) Object.assign(target, { def: { ...target.def, health: 900 } });
    untilItFires(world);
    rest(world, 4);
    for (const { harm } of targets) expect(harm).toBeGreaterThan(5);
  });
});

describe('a bank in a mech that has another across the room', () => {
  it('fires from both, each from where it stands', () => {
    const world = fitted({ core: 'unison-frame', leftArm: 'beam-cutter', rightArm: null });
    putPart(world.player.build, 'head', 'opposite-number');
    putPart(world.player.build, 'back', 'capacitor-bank');
    world.arena = { ...world.arena, cover: [] };
    Object.assign(world.player, { x: 300, y: 250, prevX: 300, prevY: 250 });
    rest(world, 1);
    const [double] = world.player.strange.doubles;
    const near = addTarget(world, 70, 9000);
    const beside = addTarget(world, 0, 9000);
    // Next to the other mech, on its way to where you point.
    const angle = Math.atan2(near.y - double!.y, near.x - double!.x);
    const at = { x: double!.x + 90 * Math.cos(angle), y: double!.y + 90 * Math.sin(angle) };
    Object.assign(beside, at);
    for (let k = 0; k < 200 && world.field.beams.length === 0; k++) {
      [near.harm, beside.harm] = [0, 0];
      step(world, { ...NO_INPUT, fire: true, aimAt: near });
    }
    const beams = world.field.beams.map(({ who, x, y }) => ({ who, x, y }));
    expect(beams).toEqual([
      { who: 0, x: 300, y: 250 },
      { who: 1, x: double!.x, y: double!.y },
    ]);
    rest(world, 3);
    expect(near.harm).toBeGreaterThan(20);
    expect(beside.harm).toBeGreaterThan(0);
  });
});

describe('the cross feed', () => {
  it('has two guns each fire the other’s rounds as well', () => {
    const world = range({ leftArm: 'autocannon', rightArm: 'scattergun', back: 'cross-feed' });
    const plain = range({ leftArm: 'autocannon', rightArm: 'scattergun', back: null });
    hold(world, 1);
    hold(plain, 1);
    expect(world.tally.shots).toBe(plain.tally.shots);
    expect(world.playerBullets.count).toBe(plain.playerBullets.count + 2);
  });

  it('has a single gun fire a round behind you too', () => {
    const world = range({ leftArm: 'autocannon', back: 'cross-feed' });
    const behind = addTarget(world, -150, 500);
    hold(world, 60);
    expect(behind.harm).toBeGreaterThan(0);
  });

  it('with Hand over, has one gun fire for both while heat locks the other', () => {
    const world = range({
      ...{ leftArm: 'autocannon', rightArm: 'scattergun' },
      back: 'cross-feed^handover',
    });
    world.player.weapon.heat.value = 1000;
    hold(world, 2);
    expect(world.player.weapon.heat.lockAge).not.toBeNull();
    const before = world.tally.shots;
    hold(world, 40);
    expect(world.tally.shots).toBeGreaterThan(before);
    expect(world.player.weapon.guns.rightArm.sinceShot! > 30).not.toBe(
      world.player.weapon.guns.leftArm.sinceShot! > 30,
    );
  });

  it('with Sync, fires both on one beat, and counts a hit by both for three', () => {
    const world = range({
      ...{ leftArm: 'autocannon', rightArm: 'scattergun' },
      back: 'cross-feed^sync',
    });
    addTarget(world, 120, 5000);
    for (let i = 0; i < 90; i++) {
      hold(world, 1);
      const { leftArm, rightArm } = world.player.weapon.guns;
      expect(leftArm.sinceShot).toBe(rightArm.sinceShot);
    }
    expect(world.tally.moments.both).toBeGreaterThan(0);
  });
});

describe('the drone cradle', () => {
  it('carries a drone of its own, which fires at what is near without the trigger', () => {
    const world = range({ leftArm: null, back: 'drone-cradle' });
    const target = addTarget(world, 150, 500);
    rest(world, 120);
    expect(target.harm).toBeGreaterThan(0);
  });

  it('has every drone fire what your other arm fires', () => {
    const world = range({ leftArm: 'spotter-drone', rightArm: 'scattergun', back: 'drone-cradle' });
    const { guns } = statsOf(world);
    expect(guns.back?.patternId).toBe(guns.rightArm?.patternId);
    expect(guns.leftArm?.patternId).toBe(guns.rightArm?.patternId);
    addTarget(world, 150, 5000);
    rest(world, 60);
    expect(world.tally.armShots.back).toBeGreaterThan(0);
    expect(world.tally.armShots.leftArm).toBeGreaterThan(0);
  });

  it('with Screen, flies its drones ahead of you to eat shots while you hold your fire', () => {
    const through = (fire: boolean): number => {
      const world = range({ leftArm: null, back: 'drone-cradle^screen' });
      const { x, y } = world.player;
      spawnBullet(world.enemyBullets, x + 200, y, Math.PI, 180, 4);
      for (let i = 0; i < 80; i++) step(world, right(world, fire));
      return world.tally.playerHits;
    };
    expect(through(true)).toBe(1);
    expect(through(false)).toBe(0);
  });

  it('with Expendable, sends every drone at what you point at, and builds it again', () => {
    const world = range({ leftArm: 'spotter-drone', back: 'drone-cradle^expendable' });
    const target = addTarget(world, 200, 500);
    // Out of the drones' own reach, so that only what is sent hurts it.
    target.x += 200;
    step(world, { ...right(world, false), aimAt: { x: target.x, y: target.y }, ability: true });
    expect(world.playerBullets.count).toBe(2);
    expect(statsOf(world).guns.back?.now?.rests).toBe(true);
    rest(world, 100);
    expect(target.harm).toBeGreaterThan(10);
    rest(world, 200);
    expect(statsOf(world).guns.back?.now?.rests).toBeFalsy();
    expect(world.tally.moments.built).toBe(1);
  });
});
