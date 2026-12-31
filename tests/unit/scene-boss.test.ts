import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { parseScenes, type SceneBook } from '../../src/data/sceneContent';
import { healthOf } from '../../src/sim/enemies';
import { visit } from '../../src/sim/run';
import { addEnemy } from '../../src/sim/spawning';
import { enemyContext, type World } from '../../src/sim/world';
import { makeBody, paintBody } from '../../src/stage/enemyBody';
import { depthOf } from '../../src/stage/space';
import { openRoom } from './foes';
import { makeRun, press, startFight } from './runWorlds';
import { stageScene } from './sceneStage';

/** What a scene may do with a boss, tried on scenes made up here (plan, Phase 11, section 4). */

const LOW = { round: 20, over: 10, frame: 20, lens: 40, look: [0, 6, 0] };
const bookOf = (cast: unknown): SceneBook =>
  parseScenes({
    poses: { stand: {}, bowed: { chest: { nod: 40 }, hips: { down: 2 } } },
    scenes: [
      {
        ...{ id: 'try', kind: 'entrance', name: 'Try', boss: 'gatekeeper', brief: 0.5 },
        ...{ vary: { mirror: false }, cast },
        shots: [
          { at: 0, from: LOW, who: 'boss' },
          { at: 0.9, home: true },
        ],
        cues: [{ kind: 'dust', at: 0.5, who: 'boss', shape: 'ring', count: 12, reach: 8, size: 2 }],
      },
    ],
  });

const DROP = {
  path: [
    { at: 0, up: 30, turn: 90 },
    { at: 0.5, ease: 'fall' },
  ],
  machine: [
    { at: 0, lights: 0, crouch: 0 },
    { at: 0.5, lights: 0, crouch: 1, ease: 'hit' },
    { at: 0.8, lights: 1, crouch: 0 },
  ],
};

/** A room whose boss has just been destroyed. */
function felled(id: string): World {
  const { world } = makeRun(5);
  visit(world, 0, 'boss');
  startFight(world);
  world.enemies.length = 0;
  expect(addEnemy(world.spawner, id, world.enemies, enemyContext(world))).toBe(true);
  world.enemies[0]!.harm = healthOf(world.enemies[0]!);
  for (let i = 0; i < 5 && !world.run!.fall; i++) press(world);
  expect(world.run!.fall?.enemyId).toBe(id);
  return world;
}

/** A room with that boss in it, whole, or both of a pair. */
function facing(id: string): World {
  const world = openRoom();
  expect(addEnemy(world.spawner, id, world.enemies, enemyContext(world))).toBe(true);
  expect(world.enemies[0]?.def.id).toBe(id);
  return world;
}

const wish = (cast: unknown, more = {}) => {
  const book = bookOf(cast);
  return { book, scene: book.scenes.get('try')!, seed: 1, ...more };
};

describe('a boss in a scene', () => {
  it.each(['gatekeeper', 'drover', 'loom', 'turnstile', 'paragon', 'twain'])(
    'is brought in and set down where the fight has it: the %s',
    (id) => {
      const world = facing(id);
      const [boss, second] = world.enemies;
      const before = JSON.stringify([world.tick, boss!.x, boss!.y, boss!.facing]);
      const cast =
        id === 'paragon'
          ? {
              path: DROP.path,
              pose: [
                { at: 0, pose: 'bowed' },
                { at: 0.8, pose: 'stand' },
              ],
            }
          : DROP;
      const { run, playTo } = stageScene(world, wish({ boss: cast }));
      const start = run.enemy(boss!)!;
      expect(start.up).toBeCloseTo(30 * world.tuning.stage.modelScale);
      expect(start.lights).toBe(id === 'paragon' ? 1 : 0);
      playTo(0.6);
      expect(run.enemy(boss!)!.up).toBe(0);
      expect(run.enemy(boss!)!.crouch).toBeGreaterThanOrEqual(0);
      playTo(1);
      const end = run.enemy(boss!)!;
      expect([end.x, end.y, end.up, end.crouch, end.nod]).toEqual([boss!.x, boss!.y, 0, 0, 0]);
      expect([end.lights, end.shown]).toEqual([1, 1]);
      // Anyone the scene does not name stands as the fight has them.
      expect(run.mech).toBeNull();
      if (second) expect(run.enemy(second)).toBeNull();
      expect(JSON.stringify([world.tick, boss!.x, boss!.y, boss!.facing])).toBe(before);
    },
  );

  it('has every lamp of its body out while the scene has its lights out', () => {
    const { content } = facing('gatekeeper');
    const def = content.enemies.get('gatekeeper')!;
    const body = makeBody(def, content, { shadow: false, decals: false });
    const lit = (share?: number): number[] => {
      paintBody(body, def, 0, 0, 0, share);
      return body.skins.map((skin) => skin.lights);
    };
    expect(new Set(lit(0))).toEqual(new Set([0]));
    expect(new Set(lit())).toEqual(new Set([1]));
  });

  it('may be one of two, each with a way of its own', () => {
    const world = facing('twain');
    const { run, playTo } = stageScene(
      world,
      wish({ boss: DROP, second: { path: [{ at: 0, side: 10 }, { at: 1 }] } }),
    );
    const [first, second] = world.enemies;
    expect(run.enemy(first!)!.up).toBeGreaterThan(0);
    expect(run.enemy(second!)!.up).toBe(0);
    playTo(1);
    expect(run.enemy(second!)!.x).toBeCloseTo(second!.x);
  });

  it('is looked at by the camera, and the last frame is the view of the fight', () => {
    const world = facing('gatekeeper');
    const { run, playTo, space } = stageScene(world, wish({ boss: DROP }));
    playTo(0.7);
    const at = run.enemy(world.enemies[0]!)!;
    const seen = new Vector3(at.x, 36, depthOf(space, at.y));
    seen.project(run.camera);
    expect(Math.abs(seen.x)).toBeLessThan(0.5);
    expect(Math.abs(seen.y)).toBeLessThan(0.8);
  });

  it('is cut short for those who have seen it, and comes to the same end', () => {
    const world = facing('gatekeeper');
    const whole = stageScene(world, wish({ boss: DROP })).run;
    const { run, playTo } = stageScene(world, wish({ boss: DROP }, { brief: true }));
    const left = run.seconds * (1 - run.share);
    expect(left).toBeCloseTo(world.tuning.scenes.briefMs / 1000);
    expect(left).toBeLessThan(whole.seconds);
    playTo(1);
    expect(run.enemy(world.enemies[0]!)!).toMatchObject({ up: 0, lights: 1, crouch: 0 });
  });
});

describe('the end of a boss in a scene', () => {
  const ending = (falls: [number, number]): SceneBook => {
    const [scene] = [...bookOf({}).scenes.values()];
    const { id, name, vary, shots, boss } = scene!;
    const kind = 'end';
    return parseScenes({
      poses: {},
      scenes: [{ id, name, vary, shots, boss, kind, falls, cast: {} }],
    });
  };

  it.each(['gatekeeper', 'paragon', 'twain'])(
    'goes by the clock of the scene, and play goes on from there: the %s',
    (id) => {
      const world = felled(id);
      const { fall } = world.run!;
      const age = fall!.age;
      const book = ending([0.2, 0.9]);
      const { run, enemies, playTo, draw } = stageScene(world, {
        ...{ book, scene: book.scenes.get('try')!, seed: 1 },
      });
      const loose = (): number => enemies.wreck()!.loose;
      playTo(0.15);
      expect(loose()).toBe(0);
      playTo(0.6);
      const middle = loose();
      expect(middle).toBeGreaterThan(0);
      playTo(1);
      const { pieces } = enemies.wreck()!;
      expect(loose()).toBe(pieces);
      expect(pieces).toBeGreaterThan(middle);
      expect([fall!.age, run.done]).toEqual([age, true]);
      // The fight's own fall is still to come, and does not take the wreck back to its beginning.
      for (let i = 0; i < 20; i++) {
        press(world);
        draw(false);
        expect(loose()).toBe(pieces);
      }
      expect(world.run!.fall!.age).toBe(age + 20);
    },
  );

  it('is for ends only', () => {
    expect(() => ending([0.9, 0.2])).toThrow(/only an end has a fall/);
  });
});
