import { Quaternion, type Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { firstLanding } from '../../src/data/sceneContent';
import type { SceneDef } from '../../src/data/sceneSchemas';
import { arrived, book, LEGS, stageScene } from './sceneStage';

/** No joint of a mech may snap round: what turns, turns over some frames. */

const DEGREES = 180 / Math.PI;
const FRAME = 1 / 60;

/** The furthest any joint turns from one frame to the next, in degrees, between two moments in seconds, and which it was. */
function fastest(scene: SceneDef, legs: string, build: string, from: number, to = Infinity) {
  const { run, mech, playTo } = stageScene(arrived(3, 0, build, legs), { scene, seed: 2 });
  const last = new Map<string, Quaternion>();
  const now = new Quaternion();
  const worst = { turn: 0, what: '' };
  for (let time = from; time <= Math.min(to, run.seconds); time += FRAME) {
    playTo(time / run.seconds);
    const { root, nodes } = mech.shown!.rig;
    root.updateMatrixWorld(true);
    for (const [name, node] of Object.entries(nodes) as [string, Object3D][]) {
      node.getWorldQuaternion(now);
      const was = last.get(name);
      if (!was) {
        last.set(name, now.clone());
        continue;
      }
      const turn = now.angleTo(was) * DEGREES;
      if (turn > worst.turn)
        Object.assign(worst, { turn, what: `${name} at ${time.toFixed(2)} s` });
      was.copy(now);
    }
  }
  return worst;
}

describe('the joints of a mech that lands', () => {
  const first = firstLanding(book)!;

  it.each(LEGS)('turn without a snap from the blow on: on %s', (legs) => {
    for (const build of ['start', 'light']) {
      const { turn, what } = fastest(first, legs, build, 1.55);
      expect(turn, `${build}: ${what}`).toBeLessThan(15);
    }
  });

  it.each(LEGS)('take some frames for the blow itself: on %s', (legs) => {
    const { turn, what } = fastest(first, legs, 'start', 1.2, 1.7);
    expect(turn, what).toBeLessThan(60);
  });

  const others = [...book.scenes.values()].filter((it) => it.kind === 'landing' && !it.first);

  it.each(others.map((scene) => [scene.id, scene] as const))('never turn over: %s', (_, scene) => {
    for (const legs of LEGS) {
      const { turn, what } = fastest(scene, legs, 'start', 0.05);
      expect(turn, `${legs}: ${what}`).toBeLessThan(60);
    }
  });
});
