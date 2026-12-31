import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { isHome, sceneFor } from '../../src/data/sceneContent';
import { visit } from '../../src/sim/run';
import type { World } from '../../src/sim/world';
import { STANCES } from '../../src/data/sceneSchemas';
import { depthOf } from '../../src/stage/space';
import { goneOf } from '../../src/stage/scenes/ways';
import { poseOfYours, swapped, type Held } from '../../src/stage/scenes/yours';
import { makeRun, startFight } from './runWorlds';
import { book, stageScene } from './sceneStage';

/** The shots with two of them in the picture, and the one that stands as you do. */

function inRoomOf(boss: string, sector: number, from: number): World {
  for (let seed = from; seed < from + 80; seed++) {
    const { world } = makeRun(seed);
    visit(world, sector, 'boss');
    startFight(world);
    if (world.enemies[0]!.def.id === boss) return world;
  }
  throw new Error(`no run under ${from + 80} has the ${boss}`);
}

describe('a shot of two', () => {
  it.each([
    ['paragon', 2, 'mech'],
    ['twain', 2, 'second'],
  ] as const)(
    'has the %s and the other one in the picture, wherever they are',
    (boss, sector, beside) => {
      const scene = sceneFor(book, 'entrance', boss)!;
      const shot = scene.shots.find((one) => !isHome(one) && one.beside === beside)!;
      const until = scene.shots[scene.shots.indexOf(shot) + 1]!.at;
      for (const from of [1, 40, 120]) {
        const world = inRoomOf(boss, sector, from);
        const { run, playTo, space } = stageScene(world, { scene, seed: from });
        playTo((shot.at + until) / 2);
        const { x, y } = beside === 'mech' ? world.player : run.enemy(world.enemies[1]!)!;
        const first = run.enemy(world.enemies[0]!)!;
        const chest = 4 * world.tuning.stage.modelScale;
        const seen = [first, { x, y }].map((at) =>
          new Vector3(at.x, chest, depthOf(space, at.y)).project(run.camera),
        );
        for (const at of seen) {
          expect(Math.abs(at.x), `${boss}, from ${from}`).toBeLessThan(1);
          expect(Math.abs(at.y), `${boss}, from ${from}`).toBeLessThan(1);
          expect(at.z).toBeLessThan(1);
        }
        expect(Math.abs(seen[0]!.x - seen[1]!.x)).toBeGreaterThan(0.2);
      }
    },
  );
});

describe('the way a boss goes', () => {
  it('is cut to the room there is, from its place or up to it', () => {
    const blocking = { mirrored: false, forward: 0, round: 0, aside: 0, before: null, pace: 1 };
    const cut = { ...blocking, reach: 0.5, onward: 0 };
    expect([goneOf(cut, -20), goneOf(cut, 0)]).toEqual([-10, 0]);
    // With a wall behind it, an end begins where it stood and comes on.
    const on = { ...blocking, reach: 0.5, onward: 10 };
    expect([goneOf(on, -20), goneOf(on, 0)]).toEqual([0, 10]);
  });
});

describe('the stance of the one that stands as you do', () => {
  const held = (left: boolean, right: boolean): Held => ({ left, right });
  const aims = (yours: Held, theirs: Held) => {
    const { leftArm, rightArm } = poseOfYours(yours, theirs, 'plain');
    return [leftArm!.aim, rightArm!.aim];
  };

  it('is yours in a mirror, gun for gun', () => {
    expect(aims(held(true, true), held(true, false))).toEqual([1, 1]);
    expect(aims(held(false, false), held(true, false))).toEqual([0, 0]);
    // One gun each: the hand that has it, whichever that is.
    expect(aims(held(true, false), held(true, false))).toEqual([1, 0]);
    expect(aims(held(false, true), held(true, false))).toEqual([1, 0]);
    expect(aims(held(true, false), held(true, true))).toEqual([0, 1]);
  });

  it('is another for every kind of legs', () => {
    const kinds = (['plain', ...STANCES] as const).map((stance) =>
      JSON.stringify(poseOfYours(held(true, true), held(true, true), stance)),
    );
    expect(new Set(kinds).size).toBe(5);
  });

  it('comes back as it was from being turned round twice', () => {
    const pose = poseOfYours(held(true, false), held(true, true), 'four');
    expect(swapped(pose)).not.toEqual(pose);
    expect(swapped(swapped(pose))).toEqual(pose);
  });
});
