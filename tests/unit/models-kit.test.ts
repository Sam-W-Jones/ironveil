import { Vector3, type BufferGeometry } from 'three';
import { describe, expect, test } from 'vitest';
import { bodyShapes, buildBody } from '../../src/models/body';
import { finish } from '../../src/models/steps';
import { FRAME_FAMILIES, FRAMES, type FrameFamily } from '../../src/models/frame';
import { walkPhase } from '../../src/models/gait';
import { hullFaces, type Point } from '../../src/models/hull';
import { Kit } from '../../src/models/kit';
import { SIDES } from '../../src/models/motion';
import { Part, partShapes, placeOutlet, type PartModel } from '../../src/models/part';
import { MechRig } from '../../src/models/rig';
import { roleIndex, ROLES } from '../../src/models/roles';
import { B, oct, P, S } from '../../src/models/shapes';
import { BODY_PIECES, MOUNTS, Skeleton } from '../../src/models/skeleton';

/** Shapes like those in the forms: a tapered box, a cut prism, and a mirrored, slanted plate. */
const SHAPES: Record<string, Point[]> = {
  box: B(1.2, 0.8, 0.6, { tw: 0.7, sz: 0.1 }),
  prism: P(oct(0.9, 0.6, 0.2), -0.6, 0.6),
  plate: S([
    [0.24, 0.9, 0.86],
    [0.42, 1.22, 1.26],
    [0.46, 1.46, 1.3],
    [0.3, 0.9, 0.1],
    [0.52, 1.46, 0],
  ]),
};

/** How far the panels and bolts under a foot stand out of its sole. */
const SOLE = 0.06;

const whole = (family: FrameFamily) => ({ core: family, legs: family, head: family });

/** Every core on every pair of legs, under every head. */
const COMBINATIONS = FRAME_FAMILIES.flatMap((core) =>
  FRAME_FAMILIES.flatMap((legs) => FRAME_FAMILIES.map((head) => ({ core, legs, head }))),
);

/** The lowest point of a piece in the world, however it stands. */
function lowest(geometry: BufferGeometry, node: Skeleton['root']): number {
  const positions = geometry.getAttribute('position');
  const at = new Vector3();
  let low = Infinity;
  for (let i = 0; i < positions.count; i++) {
    low = Math.min(low, at.fromBufferAttribute(positions, i).applyMatrix4(node.matrixWorld).y);
  }
  return low;
}

describe('hulls', () => {
  test.each(Object.entries(SHAPES))('a %s is closed and faces outward', (_, points) => {
    const { points: corners, faces } = hullFaces(points);
    const middle = corners.reduce((sum, p) => sum.add(p), new Vector3());
    middle.divideScalar(corners.length);
    const edges = new Set<string>();
    for (const face of faces) {
      expect(corners[face.corners[0]].clone().sub(middle).dot(face.normal)).toBeGreaterThan(0);
      face.corners.forEach((a, i) => {
        const edge = `${a} ${face.corners[(i + 1) % face.corners.length]}`;
        expect(edges.has(edge)).toBe(false);
        edges.add(edge);
      });
    }
    // Closed: each edge is shared by two faces, which run along it opposite ways.
    for (const edge of edges) expect(edges.has(edge.split(' ').reverse().join(' '))).toBe(true);
  });

  test.each(Object.entries(SHAPES))('a finished %s has no gaps at its chamfers', (_, points) => {
    const kit = new Kit(1);
    kit.hull('base', points, 0.04, { a: 0 });
    const { positions } = kit.buffers.get('base') ?? { positions: [] };
    const cornerAt = (i: number) =>
      positions
        .slice(i * 3, i * 3 + 3)
        .map((v) => Math.round(v * 1e5))
        .join(',');
    const open = new Map<string, number>();
    for (let i = 0; i < positions.length / 3; i += 3) {
      const triangle = [cornerAt(i), cornerAt(i + 1), cornerAt(i + 2)];
      triangle.forEach((a, k) => {
        const b = triangle[(k + 1) % 3];
        const [edge, way] = a < b ? [`${a} ${b}`, 1] : [`${b} ${a}`, -1];
        open.set(edge, (open.get(edge) ?? 0) + way);
      });
    }
    expect([...open.values()].filter((ways) => ways !== 0)).toEqual([]);
  });
});

describe('baked bodies', () => {
  test('the same family comes out the same every time', () => {
    const first = bodyShapes('swift');
    const again = finish(buildBody('swift'));
    for (const piece of BODY_PIECES) {
      for (const name of ['position', 'normal', 'shade', 'role']) {
        const a = first[piece].geometry.getAttribute(name).array;
        const b = again[piece].geometry.getAttribute(name).array;
        expect(a.length).toBe(b.length);
        expect(a.every((value, i) => value === b[i])).toBe(true);
      }
    }
  });

  test('another seed moves the panel lines', () => {
    const drawn = [1, 2].map((seed) => {
      const kit = new Kit(seed);
      kit.hull('base', B(3, 3, 3));
      return kit.buffers.get('base')?.positions;
    });
    expect(drawn[0]).not.toEqual(drawn[1]);
  });

  test.each(FRAME_FAMILIES)('every vertex of the %s has a real role and shade', (family) => {
    const lettering = [roleIndex('decal'), roleIndex('ink')];
    for (const { geometry } of Object.values(bodyShapes(family))) {
      const roles = new Set(geometry.getAttribute('role').array);
      const count = geometry.getAttribute('position').count;
      expect(geometry.getAttribute('role').count).toBe(count);
      for (const role of roles) {
        expect(ROLES[role]).toBeDefined();
        expect(lettering).not.toContain(role);
      }
      expect(geometry.getAttribute('shade').array.every((v) => v > 0 && v < 4)).toBe(true);
    }
  });
});

describe('posing', () => {
  test('every body stands with its feet on the ground', () => {
    for (const choice of COMBINATIONS) {
      const skeleton = new Skeleton(choice);
      skeleton.pose(1.7);
      skeleton.root.updateMatrixWorld(true);
      const shapes = bodyShapes(choice.legs);
      for (const foot of ['leftFoot', 'rightFoot'] as const) {
        expect(Math.abs(lowest(shapes[foot].geometry, skeleton.nodes[foot]))).toBeLessThan(SOLE);
      }
    }
  });

  test('every body holds every movement at once without a broken joint', () => {
    for (const choice of COMBINATIONS) {
      const skeleton = new Skeleton(choice);
      const { motion } = skeleton;
      Object.assign(motion, { twist: 2.5, look: 0.4, leanForward: 0.4, leanSide: -0.3 });
      Object.assign(motion, { squat: 1, lift: 0.5 });
      Object.assign(motion.arms.left, { aim: 1, kick: 2.5 });
      Object.assign(motion.arms.right, { guard: 0.5, swing: 1, carry: 1, droop: 0.4 });
      for (const stride of [0, 0.01, 5, 1000]) {
        Object.assign(motion.walk, { stride, phase: 4, direction: 2 });
        skeleton.pose(9.3);
        skeleton.root.updateMatrixWorld(true);
        const placed = [...Object.values(skeleton.nodes), ...Object.values(skeleton.mounts)];
        for (const node of placed) {
          expect(node.matrixWorld.elements.every(Number.isFinite)).toBe(true);
        }
      }
    }
  });

  test('an aimed weapon points level along the twist, whatever the body does', () => {
    const model: PartModel = {
      seeds: { main: 1, sub: 2, recoil: 3 },
      form: (main) => {
        main.hull('base', B(0.2, 0.2, 2));
        main.muzzle([0, 0, 1]);
      },
    };
    const at = new Vector3();
    const way = new Vector3();
    for (const choice of COMBINATIONS) {
      const skeleton = new Skeleton(choice);
      const { motion } = skeleton;
      const gun = new Part(model);
      Object.assign(motion, { twist: -1.2, leanForward: 0.2, leanSide: 0.15 });
      Object.assign(motion.walk, { stride: 7, phase: 2 });
      for (const side of SIDES) {
        motion.arms[side].aim = 1;
        skeleton.mounts[`${side}Grip`].add(gun.root);
        skeleton.pose(4);
        placeOutlet(gun.muzzles[0], at, way);
        expect(way.x).toBeCloseTo(Math.sin(-1.2), 6);
        expect(way.y).toBeCloseTo(0, 6);
        expect(way.z).toBeCloseTo(Math.cos(-1.2), 6);
      }
    }
  });
});

describe('walking', () => {
  const directions = { forward: 0, backward: Math.PI, sideways: Math.PI / 2, slantwise: -0.6 };
  const cases = FRAME_FAMILIES.flatMap((legs) =>
    Object.entries(directions).map(([name, direction]) => ({ legs, name, direction })),
  );

  test.each(cases)('the $legs plants its feet still, going $name', ({ legs, direction }) => {
    const skeleton = new Skeleton(whole(legs));
    const { walk } = skeleton.motion;
    const { ankle } = FRAMES[legs].legs;
    const shapes = bodyShapes(legs);
    const longest = skeleton.longestStride(direction);
    walk.direction = direction;
    for (const stride of [longest * 0.2, longest * 0.6, longest]) {
      walk.stride = stride;
      walk.phase = 0;
      const landed: Partial<Record<string, Vector3>> = {};
      let planted = 0;
      for (let i = 0; i < 240; i++) {
        const step = (stride * 2) / 240;
        skeleton.root.position.x += Math.sin(direction) * step;
        skeleton.root.position.z += Math.cos(direction) * step;
        walk.phase += walkPhase(step, stride);
        skeleton.pose(i / 60);
        skeleton.root.updateMatrixWorld(true);
        for (const foot of ['leftFoot', 'rightFoot'] as const) {
          const node = skeleton.nodes[foot];
          const at = new Vector3().setFromMatrixPosition(node.matrixWorld);
          const { x } = node.rotation;
          if (Math.abs(at.y - ankle) < 1e-9 && x === 0) {
            landed[foot] ??= at;
            expect(at.distanceTo(landed[foot])).toBeLessThan(1e-6);
            planted++;
          } else {
            delete landed[foot];
          }
          if (i % 12 === 0) {
            expect(lowest(shapes[foot].geometry, node)).toBeGreaterThan(-SOLE);
          }
        }
      }
      // Each foot is down for between 30% of the time, running flat out, and 60%, walking.
      expect(planted / 480).toBeGreaterThan(0.28);
      expect(planted / 480).toBeLessThan(0.62);
    }
  });

  test('a stride of 0 stands exactly as an idle mech does', () => {
    const idle = new Skeleton(whole('kestrel'));
    const stopped = new Skeleton(whole('kestrel'));
    stopped.motion.walk.phase = 2;
    for (const skeleton of [idle, stopped]) {
      skeleton.pose(3);
      skeleton.root.updateMatrixWorld(true);
    }
    for (const piece of BODY_PIECES) {
      expect(stopped.nodes[piece].matrixWorld.elements).toEqual(
        idle.nodes[piece].matrixWorld.elements,
      );
    }
  });
});

describe('rigs and parts', () => {
  test('a rig draws each piece in one mesh and gives each slot its own skin', () => {
    const rig = new MechRig({ core: 'swift', legs: 'condor', head: 'kestrel' }, { decals: false });
    rig.skins.legs.offline = 1;
    expect(rig.skins.core.offline).toBe(0);
    for (const piece of BODY_PIECES) {
      const meshes = rig.nodes[piece].children.filter((child) => 'geometry' in child);
      expect(meshes).toHaveLength(1);
    }
    expect(Object.keys(rig.mounts).sort()).toEqual([...MOUNTS].sort());
    rig.dispose();
  });

  test('a part keeps its moving pieces and outlets, and bakes only once', () => {
    let drawn = 0;
    const model: PartModel = {
      seeds: { main: 1, sub: 2, recoil: 9 },
      form: (main, sub) => {
        drawn++;
        main.hull('dark', B(1, 0.2, 1));
        sub('aim', [0, 1, 0], (kit) => {
          kit.hull('light', B(0.5, 0.5, 1));
          sub.recoil((barrel) => {
            barrel.cyl('steel', [0, 0, 0], [0, 0, 2], 0.1);
            barrel.muzzle([0, 0, 2], [0, 0, 1], 2);
          });
        });
      },
    };
    const part = new Part(model);
    const other = new Part(model);
    expect(drawn).toBe(1);
    expect(partShapes(model).subs.map((s) => s.name)).toEqual(['aim', 'recoil']);
    const at = new Vector3();
    const way = new Vector3();
    placeOutlet(part.muzzles[0], at, way);
    expect(at.toArray()).toEqual([0, 1, 2]);
    // The recoil slides along the barrel wherever it is aimed, and only on this copy.
    part.moving.aim?.node.rotation.set(-Math.PI / 2, 0, 0);
    part.moving.recoil?.node.position.set(0, 0, -0.5);
    placeOutlet(part.muzzles[0], at, way);
    expect(at.y).toBeCloseTo(2.5, 9);
    expect(way.y).toBeCloseTo(1, 9);
    placeOutlet(other.muzzles[0], at, way);
    expect(at.y).toBeCloseTo(1, 9);
  });
});
