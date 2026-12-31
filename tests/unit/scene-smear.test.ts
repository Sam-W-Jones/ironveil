import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { runThatMeets } from '../../dev/bossRoom';
import { leftOf } from '../../src/models/linger';
import { CameraSmear } from '../../src/stage/scenes/smear';
import { arrived, book, stageScene } from './sceneStage';

/** The smear of a scene's camera: what it drags the picture for, and what it leaves alone. */

const HERE = new Vector3(0, 0, 0);

function cameraAt(x: number, z = 100): PerspectiveCamera {
  const camera = new PerspectiveCamera(40, 16 / 9, 1, 1000);
  camera.position.set(x, 0, z);
  camera.updateMatrixWorld();
  camera.updateProjectionMatrix();
  return camera;
}

const sizeOf = ([x, y, outward]: readonly number[]): number => Math.hypot(x!, y!, outward!);

describe('the smear of a camera', () => {
  it('is as long as the way the picture went while the lens was open, and never longer than it may', () => {
    const drag = new CameraSmear();
    expect(sizeOf(drag.take(cameraAt(0), HERE, 73, 2, 0.5))).toBe(0);
    const once = drag.take(cameraAt(1), HERE, 73, 1, 0.5);
    const twice = drag.take(cameraAt(2), HERE, 73, 2, 0.5);
    expect(once[0]).toBeLessThan(0);
    expect(twice[0]).toBeCloseTo(once[0] * 2, 5);
    expect(sizeOf(drag.take(cameraAt(60), HERE, 73, 2, 0.1))).toBeCloseTo(0.1, 5);
  });

  it('leaves alone what the camera goes along with, and a camera that stands', () => {
    const drag = new CameraSmear();
    drag.take(cameraAt(0), HERE, 73, 2, 0.5);
    expect(sizeOf(drag.take(cameraAt(20), new Vector3(20, 0, 0), 73, 2, 0.5))).toBe(0);
    expect(sizeOf(drag.take(cameraAt(20), new Vector3(20, 0, 0), 73, 2, 0.5))).toBe(0);
  });

  it('is none over a cut', () => {
    const drag = new CameraSmear();
    drag.take(cameraAt(0), HERE, 73, 2, 0.5);
    drag.forget();
    expect(sizeOf(drag.take(cameraAt(50), HERE, 30, 2, 0.5))).toBe(0);
  });
});

describe('a picture that lingers', () => {
  it('is as much gone after so long, however many pictures there were in between', () => {
    expect(leftOf(35, 16) ** 2).toBeCloseTo(leftOf(35, 32), 9);
    expect(leftOf(35, 35)).toBeCloseTo(1 / Math.E, 9);
  });

  it('is gone at once where nothing is to linger, or no time passes', () => {
    expect(leftOf(0, 16)).toBe(0);
    expect(leftOf(35, 0)).toBe(0);
  });
});

describe('a landing', () => {
  const scene = book.scenes.get('hard-drop')!;

  /** The longest smear in the first frame of a shot, and in all of it. */
  function smears(still: boolean) {
    const { run, playTo } = stageScene(arrived(2, 0), { scene, seed: 3, still });
    const shotNow = (): number => scene.shots.filter(({ at }) => at <= run.share).length;
    const found = { cuts: 0, most: 0 };
    let shot = shotNow();
    playTo(
      1,
      () => {
        const size = sizeOf(run.lens.smear);
        // The way home is no cut.
        if (shot !== shotNow() && shotNow() < scene.shots.length) {
          found.cuts = Math.max(found.cuts, size);
        }
        shot = shotNow();
        found.most = Math.max(found.most, size);
      },
      1 / 60,
    );
    return found;
  }

  it('is smeared as the camera is struck and goes back, and never over a cut', () => {
    const { cuts, most } = smears(false);
    expect(cuts).toBe(0);
    expect(most).toBeGreaterThan(0.01);
  });

  it('is not smeared with less movement', () => expect(smears(true).most).toBe(0));

  it('does not trail behind the mech that falls', () => {
    const { run, playTo } = stageScene(arrived(2, 0), { scene, seed: 3 });
    playTo(1, () => expect(run.lens.linger).toBe(0), 1 / 60);
  });
});

describe('the entrance of a boss', () => {
  it('lingers from picture to picture, but not over a cut nor into the fight', () => {
    const scene = book.scenes.get('drover-in')!;
    const world = runThatMeets(scene.boss!, 3, (seed) => arrived(seed));
    const { run, playTo } = stageScene(world, { scene, seed: 3 });
    const { shots } = scene;
    const lingers: { shot: number; linger: number }[] = [];
    const shotNow = (): number => shots.filter(({ at }) => at <= run.share).length;
    playTo(1, () => lingers.push({ shot: shotNow(), linger: run.lens.linger }), 1 / 60);
    lingers.forEach(({ shot, linger }, i) => {
      if (i === 0) return;
      const cut = shot !== lingers[i - 1]!.shot && shot < shots.length;
      if (cut) expect(linger, `picture ${i}`).toBe(0);
      else if (shot < shots.length) expect(linger, `picture ${i}`).toBeGreaterThan(0.5);
    });
    expect(lingers.at(-1)!.linger).toBeLessThan(0.05);
  });
});
