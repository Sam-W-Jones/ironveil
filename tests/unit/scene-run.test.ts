import { OrthographicCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { isHome, scenesOf } from '../../src/data/sceneContent';
import { stanceOnLegs } from '../../src/stage/scenes/begin';
import { depthOf, yawOf } from '../../src/stage/space';
import { aimStageCamera } from '../../src/stage/stageCamera';
import { arrived, book, content, LEGS, lowestOf, playView, stageScene } from './sceneStage';

const landings = scenesOf(book, 'landing');
const each = landings.map((scene) => [scene.id, scene] as const);

describe.each(each)('the landing %s', (_, scene) => {
  const suits = (legs: string): boolean => {
    const build = { ...content.builds.get('start')!.slots, legs };
    return !scene.unfit.some((stance) => stance === stanceOnLegs(build, content));
  };

  it('ends with the mech where the simulation has it, as it stands in play, and changes nothing there', () => {
    for (const legs of LEGS.filter(suits)) {
      const world = arrived(11, 1, 'start', legs);
      const before = JSON.stringify([world.player, world.tick, world.enemies.length, world.run]);
      const { run, mech, draw, playTo, space } = stageScene(world, { scene, seed: 4 });
      expect(run.done).toBe(false);
      playTo(1);
      expect(run.done, legs).toBe(true);
      const { player } = world;
      const staged = run.mech!;
      expect([staged.x, staged.y, staged.up]).toEqual([player.x, player.y, 0].map(near));
      expect(staged.yaw).toBeCloseTo(yawOf(space, player.aim), 5);
      for (const turned of [staged.pitch, staged.roll]) expect(Math.cos(turned)).toBeCloseTo(1, 6);
      expect(staged.hidden).toBe(false);
      // The first frame of play has every joint where the last of the scene left it.
      const joints = (): Vector3[] =>
        Object.values(mech.shown!.rig.nodes).map((node) => node.getWorldPosition(new Vector3()));
      const last = joints();
      run.advance(0);
      mech.release();
      draw(false);
      joints().forEach((at, i) => expect(at.distanceTo(last[i]!), legs).toBeLessThan(1.5));
      expect(JSON.stringify([player, world.tick, world.enemies.length, world.run])).toBe(before);
    }
  });

  it('comes to its end however slow or short its last frames are, and no slow frame leaps over the fall', () => {
    const start = { scene, seed: 4 };
    const [slow, smooth] = [0, 1].map(() => stageScene(arrived(11, 1), start).run);
    slow!.advance(0.2);
    for (let i = 0; i < 24; i++) smooth!.advance(0.2 / 24);
    expect(slow!.share).toBeCloseTo(smooth!.share, 9);
    for (const key of ['x', 'y', 'up'] as const) {
      expect(slow!.mech![key], key).toBeCloseTo(smooth!.mech![key], 1);
    }
    // Far less than a step is left of it, and still it ends.
    slow!.advance((1 - slow!.share) * slow!.seconds - 1e-11);
    for (let i = 0; i < 3; i++) slow!.advance(1);
    expect(slow!.done).toBe(true);
  });

  it('puts no part of any mech far into the floor, nor leaves it hanging', () => {
    for (const legs of LEGS.filter(suits)) {
      for (const build of ['start', 'heavy', 'light']) {
        const world = arrived(12, 0, build, legs);
        const { run, mech, playTo } = stageScene(world, { scene, seed: 9 });
        const { lifts } = scene.cast.mech!;
        let [landed, lowest] = [false, Infinity];
        playTo(
          1,
          () => {
            if (run.mech!.hidden) return;
            const low = lowestOf(mech, world) as number;
            // One that rolls over a great gun may press its stock into the floor for a moment.
            const dip = run.mech!.pitch === 0 ? -0.9 : -1.4;
            expect(low, `${legs}, ${build}, at ${run.share.toFixed(2)}`).toBeGreaterThan(dip);
            if (low < 1) landed = true;
            if (run.share < (lifts ?? 1)) lowest = low;
          },
          1 / 12,
        );
        expect(landed, legs).toBe(true);
        // It stands on the floor until it goes up on its thrusters, if that is in the scene, and no higher than it flies.
        expect(lowest, legs).toBeLessThan(1);
        expect(lowestOf(mech, world), legs).toBeLessThan(lifts === undefined ? 1 : 2.5);
      }
    }
  });

  it('keeps the camera over the floor, and gives back just what the fight shows', () => {
    for (const seed of [1, 2, 3, 4]) {
      const world = arrived(20 + seed, seed % 3);
      const { run, playTo, space } = stageScene(world, { scene, seed });
      playTo(1, () => expect(run.camera.position.y).toBeGreaterThan(4));
      const play = new OrthographicCamera();
      const view = playView(world);
      aimStageCamera(play, space, view);
      play.updateMatrixWorld();
      // Corners of the picture, on the floor and at the height of a chest, in pixels of the page.
      for (const [dx, dy, high] of [
        [0, 0, 0],
        [300, 0, 0],
        [-300, 150, 0],
        [0, -180, 38],
        [250, 200, 38],
      ] as const) {
        const { x, y } = world.player;
        const at = new Vector3(x + dx, high, depthOf(space, y + dy));
        const [theirs, ours] = [at.clone().project(play), at.clone().project(run.camera)];
        expect(Math.abs(ours.x - theirs.x) * 480).toBeLessThan(4);
        expect(Math.abs(ours.y - theirs.y) * 270).toBeLessThan(4);
      }
    }
  });

  it('is another picture the next time, but the same from the same seed', () => {
    const world = arrived(31);
    const at = (seed: number): string => {
      const { run, playTo } = stageScene(world, { scene, seed });
      playTo(0.4);
      return [...run.camera.position, run.mech!.yaw, run.mech!.x].map((n) => n.toFixed(1)).join();
    };
    expect(at(5)).toBe(at(5));
    expect(new Set([1, 2, 3, 4, 5].map(at)).size).toBe(5);
  });

  it('stands still, shot by shot, for those who asked for less movement', () => {
    const world = arrived(41);
    const { run, playTo } = stageScene(world, { scene, seed: 2, still: true });
    const stands = new Set<string>();
    playTo(1, () => stands.add([...run.camera.position].map((n) => n.toFixed(2)).join()));
    const shots = scene.shots.filter((shot) => isHome(shot) || shot.still);
    expect(stands.size).toBeLessThanOrEqual(shots.length);
    expect(stands.size).toBeGreaterThanOrEqual(2);
  });
});

const near = (value: number): unknown => expect.closeTo(value, 3);
