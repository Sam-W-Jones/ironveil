import { Vector3, type Mesh, type Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { loadBuiltInContent } from '../../src/data/content';
import { Mech } from '../../src/models/mech';
import type { Part } from '../../src/models/part';
import type { Build } from '../../src/sim/build';
import { isPlain } from '../../src/sim/madeParts';
import { wearOf } from '../../src/stage/wear';

/**
 * Whether the parts of a machine keep clear of each other, whichever they are:
 * a core that carries arms or back parts where they were not made to go puts
 * them close together, and so do legs that are wider than two.
 */

const content = loadBuiltInContent();
const START = content.builds.get('start')!.slots;
const BARE = { ...START, leftArm: null, rightArm: null, head: null, back: null };
const idsOf = (slot: 'arm' | 'head' | 'back'): string[] =>
  [...content.parts.values()]
    .filter((part) => isPlain(part) && part.slot === slot)
    .map(({ id }) => id);

/** The side of the cubes two parts are compared in, in model units. */
const CUBE = 0.16;
/** The share of the smaller one that may be in the cubes of the other. */
const TOUCHING = 0.15;
/** How many places what turns is tried in. */
const TURNS = 16;

/** The cubes the outside of everything on a node goes through, with what turns on it turned all the way round. */
function cubes(root: Object3D, part: Part | null): Set<string> {
  const found = new Set<string>();
  const spin = part?.moving.spin?.node;
  for (let turn = 0; turn < (spin ? TURNS : 1); turn++) {
    if (spin) spin.rotation.y = (turn / TURNS) * Math.PI * 2;
    root.updateMatrixWorld(true);
    root.traverse((node) => {
      if ('geometry' in node) cover(node as Mesh, found);
    });
  }
  return found;
}

const [a, b, c, at] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];

/** Adds the cubes that a mesh's triangles go through, by points spread over each. */
function cover({ geometry, matrixWorld }: Mesh, found: Set<string>): void {
  const positions = geometry.getAttribute('position');
  const { index } = geometry;
  const count = index?.count ?? positions.count;
  const corner = (to: Vector3, i: number): Vector3 =>
    to.fromBufferAttribute(positions, index?.getX(i) ?? i).applyMatrix4(matrixWorld);
  for (let i = 0; i < count; i += 3) {
    corner(a, i);
    corner(b, i + 1);
    corner(c, i + 2);
    const longest = Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a));
    const steps = Math.max(1, Math.ceil(longest / CUBE));
    for (let u = 0; u <= steps; u++) {
      for (let v = 0; u + v <= steps; v++) {
        at.copy(a)
          .multiplyScalar(1 - (u + v) / steps)
          .addScaledVector(b, u / steps)
          .addScaledVector(c, v / steps);
        found.add(at.divideScalar(CUBE).floor().toArray().join(' '));
      }
    }
  }
}

/** What is in each slot, and the part it is unless it belongs to the body. */
const NODES = {
  leftArm: ({ parts }: Mech) => [parts.left!.root, parts.left],
  rightArm: ({ parts }: Mech) => [parts.right!.root, parts.right],
  head: ({ parts, rig }: Mech) => [parts.head?.root ?? rig.nodes.head, parts.head],
  back: ({ parts }: Mech) => [parts.back!.root, parts.back],
  legs: ({ under }: Mech) => [under!.root, null],
  hands: ({ rig }: Mech) => [rig.nodes.leftForeArm, null],
} satisfies Record<string, (mech: Mech) => [Object3D, Part | null]>;
type Worn = keyof typeof NODES;

/** The cubes of each of these parts in a slot, on a mech that wears nothing else but `build`. */
function shapes(
  build: Partial<Build>,
  slot: Worn,
  ids: readonly string[],
): Map<string, Set<string>> {
  return new Map(
    ids.map((id) => {
      const wear = wearOf({ ...BARE, ...build, [slot]: id }, content);
      const mech = new Mech(wear, { shadow: false, decals: false });
      mech.rig.root.updateMatrixWorld(true);
      const found = cubes(...NODES[slot](mech));
      mech.dispose();
      return [id, found];
    }),
  );
}

/** Every pair of the two that takes up too much of the same room. */
function meeting(some: Map<string, Set<string>>, others: Map<string, Set<string>>): string[] {
  const found: string[] = [];
  for (const [one, its] of some) {
    for (const [other, theirs] of others) {
      const shared = [...its].filter((cube) => theirs.has(cube)).length;
      const share = shared / Math.min(its.size, theirs.size);
      if (share > TOUCHING) found.push(`${one} and ${other}: ${share.toFixed(2)}`);
    }
  }
  return found;
}

describe('the parts of a machine keep clear of each other', () => {
  it('with an arm on the neck and one behind it', () => {
    const arms = idsOf('arm');
    const core = { core: 'open-frame' };
    expect(meeting(shapes(core, 'head', arms), shapes(core, 'back', arms))).toEqual([]);
  });

  it('with back parts on a shoulder, on the neck and on the back', () => {
    const backs = idsOf('back');
    const core = { core: 'unison-frame' };
    const [shoulder, neck, back] = (['rightArm', 'head', 'back'] as const).map((slot) =>
      shapes(core, slot, backs),
    );
    expect(meeting(shoulder, neck)).toEqual([]);
    expect(meeting(neck, back)).toEqual([]);
    expect(meeting(shoulder, back)).toEqual([]);
  });

  it.each(['skirmish-core', 'fission-core', 'bastion-core'])(
    'with any arm, head and back part on the frame of the %s',
    (core) => {
      const arms = shapes({ core }, 'leftArm', idsOf('arm'));
      const backs = shapes({ core }, 'back', idsOf('back'));
      const heads = shapes({ core }, 'head', idsOf('head'));
      expect(meeting(arms, backs)).toEqual([]);
      expect(meeting(arms, heads)).toEqual([]);
      expect(meeting(heads, backs)).toEqual([]);
    },
  );

  it.each(['quad-legs', 'crawler-legs', 'siege-legs'])(
    'with any arm, or none, over the %s',
    (legs) => {
      const own = shapes({}, 'legs', [legs]);
      expect(meeting(shapes({ legs }, 'hands', [legs]), own)).toEqual([]);
      expect(meeting(shapes({ legs }, 'leftArm', idsOf('arm')), own)).toEqual([]);
    },
  );
});
