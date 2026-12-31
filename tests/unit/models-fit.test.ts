import { Matrix4, Vector3, type Mesh, type Object3D } from 'three';
import { describe, expect, test } from 'vitest';
import { bake } from '../../src/models/bake';
import { FRAME_FAMILIES } from '../../src/models/frame';
import type { Point } from '../../src/models/hull';
import { Kit } from '../../src/models/kit';
import { occlude } from '../../src/models/occlusion';
import { Part } from '../../src/models/part';
import { PART_FORMS, PART_IDS } from '../../src/models/partForms';
import { MechRig } from '../../src/models/rig';
import { B } from '../../src/models/shapes';
import type { BodyPiece } from '../../src/models/skeleton';

/** The side of the cubes two pieces are compared in, in model units. */
const CUBE = 0.15;

/** The cubes the corners of a piece fall in, leaving out whatever else hangs on its node. */
function cubes(node: Object3D): Set<string> {
  const found = new Set<string>();
  const at = new Vector3();
  const meshes = node.children.filter((child): child is Mesh => 'geometry' in child);
  expect(meshes.length).toBeGreaterThan(0);
  for (const { geometry, matrixWorld } of meshes) {
    const positions = geometry.getAttribute('position');
    for (let i = 0; i < positions.count; i++) {
      at.fromBufferAttribute(positions, i).applyMatrix4(matrixWorld).divideScalar(CUBE).round();
      found.add(at.toArray().join(' '));
    }
  }
  return found;
}

describe('mixed bodies', () => {
  const pairs = FRAME_FAMILIES.flatMap((core) => FRAME_FAMILIES.map((legs) => ({ core, legs })));

  test.each(pairs)('the arms of the $core hang clear of the legs of the $legs', (pair) => {
    const rig = new MechRig({ ...pair, head: 'swift' }, { decals: false });
    rig.root.updateMatrixWorld(true);
    const legs: BodyPiece[] = ['leftThigh', 'rightThigh', 'leftShin', 'rightShin'];
    const taken = new Set(legs.flatMap((piece) => [...cubes(rig.nodes[piece])]));
    const arms: BodyPiece[] = ['leftForeArm', 'rightForeArm', 'leftHand', 'rightHand'];
    for (const piece of arms) {
      const shared = [...cubes(rig.nodes[piece])].filter((cube) => taken.has(cube));
      // The Condor's own guards brush its thighs, as they do in the reference.
      expect(shared.length, piece).toBeLessThan(6);
    }
    rig.dispose();
  });
});

describe('baked shading', () => {
  /** How bright each corner of a flat plate is, with whatever `draw` adds standing round it. */
  const shadesOf = (draw?: (kit: Kit) => void): number[] => {
    const plate = new Kit(1);
    plate.hull('base', B(1, 0.2, 1), 0.02, { a: 0 });
    const pieces = [bake(plate)];
    if (draw) {
      const other = new Kit(2);
      draw(other);
      pieces.push(bake(other));
    }
    occlude(pieces.map(({ geometry }) => ({ geometry, place: new Matrix4() })));
    return [...pieces[0].geometry.getAttribute('shade').array];
  };
  const mean = (values: number[]): number => values.reduce((a, b) => a + b, 0) / values.length;

  test('one piece darkens another beside it, and not one far away', () => {
    const wallAt = (at: Point) => (kit: Kit) =>
      kit.at(at, 0, () => kit.hull('base', B(1.4, 1.4, 0.2), 0.02, { a: 0 }));
    const alone = shadesOf();
    expect(mean(shadesOf(wallAt([0, 0.3, 0.7])))).toBeLessThan(mean(alone) * 0.95);
    expect(shadesOf(wallAt([0, 0.3, 6]))).toEqual(alone);
  });
});

describe('close-ups', () => {
  /** This one is seen from the front, for the cells it fires from. */
  const FRONT = 'missile-rack';

  test.each(PART_IDS.filter((id) => PART_FORMS[id].mount === 'back'))(
    'the %s shows its nozzles, or its cells',
    (id) => {
      const { model, display } = PART_FORMS[id];
      const { nozzles, muzzles } = new Part(model, { decals: false });
      const facing = (id === FRONT ? muzzles : nozzles).map(
        ({ at }) => at.clone().applyAxisAngle(new Vector3(0, 1, 0), display.yaw).z,
      );
      expect(Math.max(...facing)).toBeGreaterThan(0);
    },
  );
});
