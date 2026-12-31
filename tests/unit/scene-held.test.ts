import { describe, expect, it } from 'vitest';
import { sceneFor } from '../../src/data/sceneContent';
import { spawnBullet } from '../../src/sim/bullets';
import { healthOf } from '../../src/sim/enemies';
import { visit } from '../../src/sim/run';
import { statsOf, type World } from '../../src/sim/world';
import { FightMarks } from '../../src/stage/fightMarks';
import { GearMarks } from '../../src/stage/gearMarks';
import { Glows } from '../../src/stage/glows';
import type { Marks } from '../../src/stage/marks';
import { ShellActors } from '../../src/stage/shellActors';
import type { Staging } from '../../src/stage/staging';
import { Telegraphs } from '../../src/stage/telegraphs';
import { makeRun, press, startFight } from './runWorlds';
import { book, content, stageScene } from './sceneStage';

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
    const [gear, glows, shells] = [new GearMarks(), new Glows(), new ShellActors(new Telegraphs())];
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
        gear: count(() => gear.draw(500, 300, moment)),
        glows: count(() => glows.shots(moment)),
        shells: count(() => shells.draw(moment)),
        flying: shells.root.visible,
      };
    };
    const shown = laid(null);
    // The sweep's arc, its edge, its trail and its blade, and the shield's two.
    expect(shown.gear).toBeGreaterThanOrEqual(6);
    expect(shown.glows).toBeGreaterThan(0);
    expect(shown.shells).toBeGreaterThan(0);
    const { hudBack } = world.tuning.scenes;
    playTo(1, () => {
      expect(run.back > 0).toBe(run.home > hudBack);
      const none = { gear: 0, glows: 0, shells: 0, flying: false };
      expect(laid(run)).toEqual(run.home > hudBack ? shown : none);
    });
    expect(run.back).toBe(1);
  });

  it('is drawn as faint as it is asked to be, and no more after that', () => {
    const { world } = busyEnd();
    const marks = new FightMarks(stageScene(world, wishFor(world)).space);
    const strengths: number[] = [];
    const each = layers(marks);
    marks.faded(0.25, () => strengths.push(...each.map(({ strength }) => strength)));
    marks.faded(0, () => strengths.push(-1));
    expect(strengths).toEqual([0.25, 0.25, 0.25]);
    expect(each.map(({ strength }) => strength)).toEqual([1, 1, 1]);
  });
});

const wishFor = (world: World) => ({
  scene: sceneFor(book, 'end', world.run!.fall!.enemyId)!,
  seed: 1,
});
