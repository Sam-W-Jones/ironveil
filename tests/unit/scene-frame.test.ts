import { Vector3, type BufferGeometry, type Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { destroy, runThatMeets } from '../../dev/bossRoom';
import { defaultTuning } from '../../src/config/tuning';
import { scenesOf } from '../../src/data/sceneContent';
import { createWorld, type World } from '../../src/sim/world';
import { depthOf } from '../../src/stage/space';
import { stanceOnLegs } from '../../src/stage/scenes/begin';
import { arrived, book, content, playView, stageScene } from './sceneStage';

/** What the scenes' cameras have in the picture, and what they keep out of it. */

type Staged = ReturnType<typeof stageScene>;

/** How much of the picture's half height the bars leave. */
const SEEN = 1 - 2 * defaultTuning().scenes.bar;

/** The heights of the lowest and the highest of something in the picture, from -1 to 1. */
function edgesOf(root: Object3D, { run }: Staged, world: World): [number, number] {
  run.aim(playView(world));
  run.camera.updateMatrixWorld();
  root.updateMatrixWorld(true);
  const at = new Vector3();
  const heights: number[] = [];
  root.traverseVisible((node) => {
    const { geometry } = node as unknown as { geometry?: BufferGeometry };
    const points = geometry?.getAttribute('position');
    if (!points) return;
    for (let i = 0; i < points.count; i += 7) {
      at.fromBufferAttribute(points, i).applyMatrix4(node.matrixWorld).project(run.camera);
      heights.push(at.y);
    }
  });
  return [Math.min(...heights), Math.max(...heights)];
}

describe('a landing', () => {
  const landings = scenesOf(book, 'landing');
  const cases = ['biped-legs', 'sprint-legs', 'quad-legs', 'siege-legs', 'crawler-legs'].flatMap(
    (legs) => {
      const stance = stanceOnLegs({ ...content.builds.get('start')!.slots, legs }, content);
      const fit = landings.filter(({ unfit }) => !unfit.some((kind) => kind === stance));
      return fit.map((scene) => ({ legs, scene, id: scene.id }));
    },
  );

  it.each(cases)('has all of the mech between the bars once it is down: $id on $legs', (one) => {
    const { legs, scene } = one;
    const world = arrived(2, 0, 'start', legs);
    const staged = stageScene(world, { scene, seed: 7919 });
    const [last, home] = scene.shots.slice(-2).map(({ at }) => at) as [number, number];
    for (const share of [0.6, 0.8, 0.97]) {
      staged.playTo(last + (home - last) * share, undefined, 1 / 10);
      const [low, high] = edgesOf(staged.mech.shown!.rig.root, staged, world);
      expect(low, `feet, ${share} of the way`).toBeGreaterThan(-SEEN);
      expect(high, `head, ${share} of the way`).toBeLessThan(SEEN);
    }
  });
});

const begin = (seed: number): World =>
  createWorld({
    ...{ seed, tuning: defaultTuning(), content, mode: 'run' },
    build: content.builds.get('start')!.slots,
  });

/** A room without cover and with this boss in it, just as it is destroyed, and you `far` pixels from it the way of `angle`. */
function endOf(
  boss: string,
  [across, down]: readonly [number, number],
  far: number,
  angle: number,
) {
  const world = runThatMeets(boss, 1, begin);
  world.arena = { ...world.arena, cover: [] };
  const { floor } = world.arena;
  const [x, y] = [floor.x + floor.w * across, floor.y + floor.h * down];
  const [px, py] = [x + Math.cos(angle) * far, y + Math.sin(angle) * far];
  Object.assign(world.enemies[0]!, { x, y, prevX: x, prevY: y, facing: angle });
  Object.assign(world.player, { x: px, y: py, prevX: px, prevY: py, aim: angle + Math.PI });
  const fell = destroy(world);
  Object.assign(fell[0]!, { facing: angle });
  return { world, fell };
}

describe("a boss's end", () => {
  it.each([
    ['north', [0.3, 0.1], Math.PI / 2],
    ['south', [0.7, 0.9], -Math.PI / 2],
    ['west', [0.08, 0.3], 0],
    ['east', [0.92, 0.7], Math.PI],
  ] as const)(
    'has the Drover before the camera, and not round it, at the %s wall',
    (_, at, way) => {
      const { world, fell } = endOf('drover', at, 300, way);
      const scene = book.scenes.get('drover-out')!;
      const wide = fell[0]!.def.radius;
      for (const seed of [3, 4]) {
        const staged = stageScene(world, { scene, seed, fell });
        const { run, space } = staged;
        staged.playTo(
          scene.falls![0]!,
          () => {
            run.aim(playView(world));
            run.camera.updateMatrixWorld();
            const { x, y } = run.enemy(fell[0]!)!;
            const chest = new Vector3(x, 4 * world.tuning.stage.modelScale, depthOf(space, y));
            expect(chest.distanceTo(run.camera.position)).toBeGreaterThan(wide * 1.5);
            chest.project(run.camera);
            expect(Math.abs(chest.x), `at ${run.share}`).toBeLessThan(1);
            expect(Math.abs(chest.y), `at ${run.share}`).toBeLessThan(1);
          },
          1 / 10,
        );
      }
    },
  );

  it.each(['gatekeeper', 'turnstile', 'loom'])(
    'keeps you from between the camera and the %s, at arm’s length too',
    (boss) => {
      const scene = book.scenes.get(`${boss}-out`)!;
      for (let i = 0; i < 8; i++) {
        const { world, fell } = endOf(boss, [0.5, 0.5], 90, (i * Math.PI) / 4);
        const unit = world.tuning.stage.modelScale;
        const staged = stageScene(world, { scene, seed: i + 1, fell });
        const { run, space } = staged;
        const chestAt = ({ x, y }: { x: number; y: number }) =>
          new Vector3(x, 4 * unit, depthOf(space, y));
        let [seen, crossed] = [0, 0];
        staged.playTo(
          scene.falls![0]!,
          () => {
            run.aim(playView(world));
            const eye = run.camera.position.clone();
            const way = chestAt(fell[0]!).sub(eye);
            const yours = chestAt(world.player).sub(eye);
            const along = yours.dot(way) / way.length();
            seen += 1;
            if (along <= 0 || along >= way.length()) return;
            if (yours.addScaledVector(way.normalize(), -along).length() < 4 * unit) crossed += 1;
          },
          1 / 10,
        );
        expect(crossed / seen, `at ${i * 45} degrees`).toBeLessThan(0.2);
      }
    },
  );
});

describe('the Paragon', () => {
  it.each([
    ['as it kneels before its fight', 'paragon-in', [0.05, 0.15, 0.25]],
    ['as it stands and turns', 'paragon-in', [0.36, 0.48, 0.6]],
    ['as it kneels at its end', 'paragon-out', [0.2, 0.3, 0.4, 0.55]],
  ] as const)('is whole between the bars %s', (_, id, shares) => {
    const scene = book.scenes.get(id)!;
    for (const seed of [1, 40]) {
      const world = runThatMeets('paragon', seed, begin);
      const fell = scene.kind === 'end' ? destroy(world) : [];
      const staged = stageScene(world, { scene, seed, fell });
      for (const share of shares) {
        staged.playTo(share, undefined, 1 / 10);
        const [low, high] = edgesOf(staged.enemies.root, staged, world);
        expect(low, `foot at ${share}`).toBeGreaterThan(-SEEN - 0.02);
        expect(high, `top at ${share}`).toBeLessThan(SEEN + 0.02);
      }
    }
  });
});

describe('a still picture', () => {
  it('that ends as the boss is cut to another place shows it where it was', () => {
    const world = runThatMeets('gatekeeper', 1, begin, true);
    const boss = world.enemies[0]!;
    const scene = book.scenes.get('gatekeeper-in')!;
    const { run, playTo, space } = stageScene(world, { scene, seed: 1, still: true });
    const home = scene.shots.at(-1)!.at;
    playTo(
      home - 0.02,
      () => {
        run.aim(playView(world));
        run.camera.updateMatrixWorld();
        const { x, y } = run.enemy(boss)!;
        const chest = new Vector3(x, 4 * world.tuning.stage.modelScale, depthOf(space, y));
        chest.project(run.camera);
        expect(Math.abs(chest.x), `at ${run.share}`).toBeLessThan(0.5);
        expect(Math.abs(chest.y), `at ${run.share}`).toBeLessThan(0.5);
        expect(chest.z).toBeLessThan(1);
      },
      1 / 10,
    );
  });
});
