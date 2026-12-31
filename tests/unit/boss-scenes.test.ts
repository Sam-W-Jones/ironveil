import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { isHome, sceneFor, scenesOf } from '../../src/data/sceneContent';
import type { SceneDef } from '../../src/data/sceneSchemas';
import { healthOf } from '../../src/sim/enemies';
import type { Enemy } from '../../src/sim/enemy';
import { visit } from '../../src/sim/run';
import type { World } from '../../src/sim/world';
import { depthOf, yawOf } from '../../src/stage/space';
import { makeRun, press, startFight } from './runWorlds';
import { book, content, stageScene } from './sceneStage';

/** The entrance and the end of each boss (plan, Phase 11, section 4), played in its own room. */

const BOSSES = [
  ['gatekeeper', 0],
  ['drover', 0],
  ['loom', 1],
  ['turnstile', 1],
  ['paragon', 2],
  ['twain', 2],
] as const;
type Boss = (typeof BOSSES)[number][0];
const scene = (kind: 'entrance' | 'end', boss: Boss): SceneDef => sceneFor(book, kind, boss)!;

/** A run in that boss's own room, as it comes. */
function met(boss: Boss, sector: number, from = 1): World {
  for (let seed = from; seed < from + 80; seed++) {
    const { world } = makeRun(seed);
    visit(world, sector, 'boss');
    startFight(world);
    if (world.enemies[0]!.def.id === boss) return world;
  }
  throw new Error(`no run under ${from + 80} has the ${boss}`);
}

/** The same, a moment after it was destroyed, with the bodies it had. */
function felled(boss: Boss, sector: number, from = 1): { world: World; fell: Enemy[] } {
  const world = met(boss, sector, from);
  for (let i = 0; i < 90; i++) press(world);
  const fell = world.enemies.filter(({ def }) => def.id === boss);
  for (const enemy of world.enemies) enemy.harm = healthOf(enemy);
  for (let i = 0; i < 5 && !world.run!.fall; i++) press(world);
  expect(world.run!.fall?.enemyId).toBe(boss);
  return { world, fell };
}

describe('the scenes of the bosses', () => {
  it('are two for every boss there is, of no more than four shots', () => {
    const bosses = [...content.enemies.values()].filter(({ rank }) => rank === 'boss');
    expect(BOSSES.map(([boss]) => boss).sort()).toEqual(bosses.map(({ id }) => id).sort());
    for (const [boss] of BOSSES) {
      for (const kind of ['entrance', 'end'] as const) {
        const { shots } = scene(kind, boss);
        expect(shots.filter((shot) => !isHome(shot)).length, boss).toBeLessThanOrEqual(3);
        expect(isHome(shots.at(-1)), boss).toBe(true);
      }
    }
  });

  it('name the boss as the game does, in the short of the entrance as well', () => {
    for (const [boss] of BOSSES) {
      const { cues, brief } = scene('entrance', boss);
      const cards = cues.filter((cue) => cue.kind === 'caption');
      expect(cards.map(({ text }) => text)).toEqual([
        content.enemies.get(boss)!.name.toUpperCase(),
      ]);
      expect(brief).toBeGreaterThan(0.3);
      expect(cards[0]!.until, boss).toBeGreaterThan(brief + 0.3);
    }
  });

  it('have a sound of their own each', () => {
    const soundsOf = ({ cues }: SceneDef): string[] =>
      cues.flatMap((cue) => (cue.kind === 'sound' ? [cue.sound] : []));
    const others = scenesOf(book, 'landing').flatMap(soundsOf);
    const own = BOSSES.map(([boss]) => {
      const rest = BOSSES.filter(([other]) => other !== boss).flatMap(([other]) =>
        soundsOf(scene('entrance', other)),
      );
      const heard = soundsOf(scene('entrance', boss)).filter(
        (sound) => !others.includes(sound) && !rest.includes(sound),
      );
      expect(heard.length, boss).toBeGreaterThan(0);
      return heard[0];
    });
    expect(new Set(own).size).toBe(BOSSES.length);
  });
});

describe('the entrance of a boss', () => {
  it.each(BOSSES)('leaves the %s just as the fight has it, whole or cut short', (boss, sector) => {
    for (const brief of [false, true]) {
      const world = met(boss, sector);
      const told = JSON.stringify([
        world.tick,
        world.enemies.map(({ x, y, facing }) => [x, y, facing]),
      ]);
      const { run, playTo, space } = stageScene(world, {
        ...{ scene: scene('entrance', boss), seed: 4, brief },
      });
      expect(run.seconds * (1 - run.share)).toBeGreaterThan(1);
      playTo(1, undefined, 1 / 20);
      for (const enemy of world.enemies) {
        const staged = run.enemy(enemy)!;
        expect(staged.x).toBeCloseTo(enemy.x, 6);
        expect(staged.y).toBeCloseTo(enemy.y, 6);
        for (const key of ['up', 'crouch', 'nod', 'tip', 'sunk', 'litFrom'] as const) {
          expect(staged[key], key).toBeCloseTo(0, 6);
        }
        expect(staged).toMatchObject({ lights: 1, litTo: 1, shown: 1 });
        expect(Math.cos(staged.yaw - yawOf(space, enemy.facing))).toBeCloseTo(1, 6);
        // The ring of one is as well turned one way as another.
        if (boss !== 'loom') expect(Math.cos(staged.head)).toBeCloseTo(1, 6);
      }
      expect(run.dark).toBeCloseTo(0, 6);
      expect(
        JSON.stringify([world.tick, world.enemies.map(({ x, y, facing }) => [x, y, facing])]),
      ).toBe(told);
    }
  });

  it.each(BOSSES)('has the %s large in the picture as its name is shown', (boss, sector) => {
    for (const from of [1, 90]) {
      const world = met(boss, sector, from);
      const { run, playTo, space } = stageScene(world, { scene: scene('entrance', boss), seed: 9 });
      while (!run.caption && !run.done) playTo(run.share + 0.02);
      const { x, y, up } = run.enemy(world.enemies[0]!)!;
      const at = (high: number): Vector3 =>
        new Vector3(x, up + high * world.tuning.stage.modelScale, depthOf(space, y)).project(
          run.camera,
        );
      const [foot, head] = [at(0), at(8 * content.enemies.get(boss)!.model.scale)];
      expect(Math.abs(head.x)).toBeLessThan(1);
      // The picture is two high.
      expect(head.y - foot.y).toBeGreaterThan(0.45);
    }
  });

  it('has your mech turn to the one that comes, and aim as you do again before it is over', () => {
    for (const [boss, sector] of [
      ['drover', 0],
      ['paragon', 2],
    ] as const) {
      const world = met(boss, sector);
      // The other way than the boss is.
      const { player } = world;
      const { x, y } = world.enemies[0]!;
      player.aim = Math.atan2(player.y - y, player.x - x);
      const { run, playTo, space } = stageScene(world, { scene: scene('entrance', boss), seed: 2 });
      const off = (aim: number): number => Math.cos(run.mech!.yaw - yawOf(space, aim));
      playTo(0.8);
      expect(off(player.aim)).toBeLessThan(-0.95);
      playTo(1);
      expect(off(player.aim)).toBeCloseTo(1, 6);
      expect(run.mech).toMatchObject({ x: player.x, y: player.y, hidden: false });
    }
  });

  it('has the one stand as your mech does, whichever parts it has', () => {
    const world = met('paragon', 2);
    const { run, playTo } = stageScene(world, { scene: scene('entrance', 'paragon'), seed: 1 });
    playTo(0.85);
    // One gun in the hand, up, and its own answers it, in the hand that has it.
    expect(run.enemy(world.enemies[0]!)!.act.leftArm.aim).toBeCloseTo(1);
    Object.assign(world.player.build, { leftArm: null, rightArm: null });
    const bare = stageScene(world, { scene: scene('entrance', 'paragon'), seed: 1 });
    bare.playTo(0.85);
    expect(bare.run.enemy(world.enemies[0]!)!.act.leftArm.aim).toBeCloseTo(0);
  });
});

describe('the end of a boss', () => {
  it.each(BOSSES)('has the %s stand to its last, and leaves it in pieces', (boss, sector) => {
    const { world, fell } = felled(boss, sector);
    const def = scene('end', boss);
    const { run, enemies, playTo } = stageScene(world, { scene: def, seed: 4, fell });
    const age = world.run!.fall!.age;
    const loose = (): number => enemies.wreck()!.loose;
    playTo(def.falls![0] - 0.02);
    expect(run.enemy(fell[0]!)).not.toBeNull();
    expect(loose()).toBe(0);
    playTo((def.secondFalls ?? def.falls!)[1] + 0.01);
    expect(loose()).toBe(enemies.wreck()!.pieces);
    // All of it has come apart before the view is back.
    expect(run.home).toBeLessThan(0.95);
    playTo(1);
    expect(world.run!.fall!.age).toBe(age);
    // Where the simulation says, but for one that needs room for its last charge.
    const { x, y } = run.enemy(fell[0]!)!;
    const off = Math.hypot(x - world.run!.fall!.x, y - world.run!.fall!.y);
    expect(off).toBeLessThan(boss === 'drover' ? 90 : 0.01);
  });

  it('comes to the second of a pair after the first', () => {
    const { world, fell } = felled('twain', 2);
    const def = scene('end', 'twain');
    const { run, playTo } = stageScene(world, { scene: def, seed: 4, fell });
    const [first, second] = fell;
    const apart = (): number => {
      const [a, b] = [run.enemy(first!)!, run.enemy(second!)!];
      return Math.hypot(a.x - b.x, a.y - b.y);
    };
    const before = apart();
    playTo(def.falls![1]);
    expect([run.fallen(false), run.fallen(true)]).toEqual([1, 0]);
    playTo(def.secondFalls![0]);
    expect(apart()).toBeLessThan(Math.min(before, 90));
  });

  it.each(BOSSES)('may be skipped, and the %s falls where it was destroyed', (boss, sector) => {
    const { world, fell } = felled(boss, sector);
    const { run, enemies, playTo, draw } = stageScene(world, {
      ...{ scene: scene('end', boss), seed: 4, fell },
    });
    playTo(0.1);
    expect(run.enemy(fell[0]!)).not.toBeNull();
    for (let i = 0; i < 130 && world.run!.fall; i++) {
      press(world);
      draw(false);
    }
    const { loose, pieces } = enemies.wreck()!;
    expect(loose).toBe(pieces);
    expect(world.enemies).toEqual([]);
  });
});
