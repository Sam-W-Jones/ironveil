import { describe, expect, it } from 'vitest';
import { sceneFor } from '../../src/data/sceneContent';
import { spawnBullet } from '../../src/sim/bullets';
import { healthOf } from '../../src/sim/enemies';
import { visit } from '../../src/sim/run';
import { statsOf, type World } from '../../src/sim/world';
import { FightMarks } from '../../src/stage/fightMarks';
import { Glows } from '../../src/stage/glows';
import type { Marks } from '../../src/stage/marks';
import { MechActor } from '../../src/stage/mechActor';
import { PartsShow } from '../../src/stage/partsShow';
import { ShellActors } from '../../src/stage/shellActors';
import type { Staging } from '../../src/stage/staging';
import { Telegraphs } from '../../src/stage/telegraphs';
import { makeRun, press, startFight } from './runWorlds';
import { book, content, stageScene } from './sceneStage';
import { show } from './stages';

/** What shows how a fight stands is held as it was all through a scene, so it stays out of the picture. */

const armWith = (what: 'sweep' | 'shield'): string =>
  [...content.parts.values()].find((part) => what in part && part[what as never])!.id;

/** The three lists that marks are added to. */
const layers = (marks: FightMarks): Marks[] =>
  ['lights', 'floor', 'air'].map((name) => Reflect.get(marks, name) as Marks);

/** An end that breaks into everything you can have going on at once. */
function busyEnd(): { world: World; fell: World['enemies'][number][] } {
  const { world } = makeRun(3);
  visit(world, 0, 'boss');
  startFight(world);
  const fell = world.enemies.filter(({ def }) => def.rank === 'boss');
  for (const enemy of world.enemies) enemy.harm = healthOf(enemy);
  for (let i = 0; i < 5 && !world.run!.fall; i++) press(world);
  const { player } = world;
  Object.assign(player.build, { leftArm: armWith('sweep'), rightArm: armWith('shield') });
  const { leftArm, rightArm } = player.weapon.guns;
  Object.assign(leftArm.sweep, { age: 2, angle: 0 });
  rightArm.up = true;
  spawnBullet(world.playerBullets, 300, 300, 0, 100, 5);
  world.shells.push({
    ...{ side: 'player', x0: 200, y0: 200, x1: 500, y1: 400, age: 20, prevAge: 19, steps: 60 },
    ...{ radius: 40, damage: 1, pierces: false, burst: null, maker: null },
  });
  return { world, fell };
}

describe('what a scene holds as it was', () => {
  it('is out of the picture until the camera is all but home: sweep, shield, shots and shells', () => {
    const { world, fell } = busyEnd();
    const scene = sceneFor(book, 'end', world.run!.fall!.enemyId)!;
    const { run, playTo, space } = stageScene(world, { scene, seed: 2, fell });
    const marks = new FightMarks(space);
    const [parts, glows, shells] = [
      new PartsShow(),
      new Glows(),
      new ShellActors(new Telegraphs()),
    ];
    /** How many marks each of them puts on the stage. */
    const laid = (staging: Staging | null) => {
      const moment = {
        ...{ world, stats: statsOf(world), tuning: world.tuning, space, marks, staging },
        ...{ alpha: 1, time: 1, dt: 0, mesh: { shadow: false, decals: false } },
      };
      const count = (draw: () => void): number => {
        marks.begin(0, world.tuning.sparks);
        draw();
        return layers(marks).reduce((sum, { size }) => sum + size, 0);
      };
      return {
        parts: count(() => parts.draw({ x: 500, y: 300, height: 0, shown: null }, moment)),
        glows: count(() => glows.shots(moment)),
        shells: count(() => shells.draw(moment)),
        flying: shells.root.visible,
        out: parts.root.visible,
      };
    };
    const shown = laid(null);
    // The sweep's arc, its edge, its trail and its blade, and the shield's two.
    expect(shown.parts).toBeGreaterThanOrEqual(6);
    expect(shown.glows).toBeGreaterThan(0);
    expect(shown.shells).toBeGreaterThan(0);
    const { hudBack } = world.tuning.scenes;
    playTo(1, () => {
      expect(run.back > 0).toBe(run.home > hudBack);
      const none = { parts: 0, glows: 0, shells: 0, flying: false, out: false };
      expect(laid(run)).toEqual(run.home > hudBack ? shown : none);
    });
    expect(run.back).toBe(1);
  });

  it('has what your parts have thrown or sent out back on your mech, and lets it go again after', () => {
    const { world, fell } = busyEnd();
    const { player } = world;
    Object.assign(player.build, {
      ...{ leftArm: 'arc-blade', rightArm: 'bulwark-shield', back: 'opposite-number' },
    });
    const scene = sceneFor(book, 'end', world.run!.fall!.enemyId)!;
    const { run, playTo, space } = stageScene(world, { scene, seed: 2, fell });
    const marks = new FightMarks(space);
    const [mech, parts] = [new MechActor(), new PartsShow()];
    player.gear.disc = 'rightArm';
    const seen = (staging: Staging | null) => {
      const moment = {
        ...{ world, stats: statsOf(world), tuning: world.tuning, space, marks, staging },
        ...{ alpha: 1, time: 1, dt: 0, mesh: { shadow: false, decals: false } },
      };
      marks.begin(0, world.tuning.sparks);
      mech.draw(moment);
      parts.draw(mech, moment);
      const model = mech.shown!;
      return { shield: model.partIn('right')!.root.visible, out: parts.root.visible };
    };
    expect(seen(null)).toEqual({ shield: false, out: true });
    playTo(1, () => {
      const bare = run.back <= 0;
      expect(seen(run)).toEqual({ shield: bare, out: !bare });
    });
    expect(run.back).toBe(1);
    expect(seen(null)).toEqual({ shield: false, out: true });
  });

  it.each(['gatekeeper', 'drover', 'twain', 'paragon', 'loom', 'turnstile'])(
    'shows your mech whole and in its own colours at the end of the %s, hit or not, and as it was after',
    (boss) => {
      const { world } = busyEnd();
      const { player } = world;
      player.armour.sinceHit = 2;
      const scene = sceneFor(book, 'end', boss)!;
      const { mech, draw, playTo } = stageScene(world, { scene, seed: 2, fell: [] });
      playTo(1, () => expect(mech.report()).toMatchObject({ flash: 0, opacity: 1 }));
      draw(false);
      expect(mech.report().flash).toBeGreaterThan(0);
      expect(mech.report().opacity).toBe(world.tuning.mech.invulnerableAlpha);
    },
  );

  it.each([
    ['a jump', { legs: 'quad-legs^leap' }, { dash: true, moveX: 1 }, 8],
    ['a lift', { back: 'vector-jets^updraft' }, { ability: true }, 25],
  ] as const)(
    'brings a mech in %s down for a scene, and up again after it',
    (_, parts, keys, n) => {
      const { world, fell } = busyEnd();
      const { player } = world;
      Object.assign(player.build, parts);
      const { arena } = world;
      world.arena = { ...arena, cover: [] };
      const { mech, enemies, draw, play } = show(world);
      play(1, keys);
      play(n);
      const { height } = mech;
      const scene = sceneFor(book, 'end', 'gatekeeper')!;
      const { run, playTo } = stageScene(world, { scene, seed: 2, fell }, { mech, enemies });
      let last = height;
      playTo(1, () => {
        expect(run.mech).toBeNull();
        // Eased, not dropped.
        expect(mech.height).toBeLessThanOrEqual(last);
        expect(last - mech.height).toBeLessThan(height * 0.7);
        if (run.share > 0.15) expect(mech.height).toBeLessThan(1);
        last = mech.height;
      });
      for (let i = 0; i < 60; i++) draw();
      expect(mech.height).toBeCloseTo(height, 0);
      expect(height).toBeGreaterThan(20);
    },
  );

  it('is drawn as faint as it is asked to be, and no more after that', () => {
    const { world } = busyEnd();
    const marks = new FightMarks(stageScene(world, wishFor(world)).space);
    const strengths: number[] = [];
    const each = layers(marks);
    marks.faded(0.25, () => strengths.push(...each.map(({ strength }) => strength)));
    marks.faded(0, () => strengths.push(-1));
    expect(strengths).toEqual([0.25, 0.25, 0.25]);
    expect(each.map(({ strength }) => strength)).toEqual([1, 1, 1]);

    // One in another is fainter than either, and leaves the other as it was.
    strengths.length = 0;
    marks.faded(0.5, () => {
      marks.faded(0.5, () => strengths.push(each[2]!.strength));
      strengths.push(each[2]!.strength);
    });
    expect(strengths).toEqual([0.25, 0.5]);
  });
});

const wishFor = (world: World) => ({
  scene: sceneFor(book, 'end', world.run!.fall!.enemyId)!,
  seed: 1,
});
