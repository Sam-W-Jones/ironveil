import { Group, type Object3D } from 'three';
import type { DressId } from '../data/modelIds';
import type { Baked, MeshOptions } from './bake';
import {
  balancePost,
  balanceWheel,
  duct,
  ductFan,
  foldedShin,
  foldedSole,
  gunTower,
  leanFins,
  rangeBar,
  relays,
  runner,
} from './forms/strangeFrames';
import { buildingPiece, hang } from './hung';
import type { Point } from './hull';
import type { Kit } from './kit';
import type { BodyPiece, Corner } from './skeleton';
import type { Skin } from './skin';
import { finish, type InSteps } from './steps';

/**
 * What a strange core, head or pair of legs wears over a plain frame, so that
 * it has an outline of its own. A frame's body is shared by every part that
 * names it; this is hung on the same joints, in the same skin, so it lights
 * up, flashes and goes dark with the rest of its slot.
 */

/** One shape of a dress, and the piece of the body it hangs on. */
interface DressPiece {
  readonly on: BodyPiece;
  /** Where on that piece its middle is: at its joint unless given. */
  readonly at?: Point;
  readonly draw: (kit: Kit) => void;
  /** -1 for the other side's copy. */
  readonly mirror?: -1;
  /** How it moves: `rocks` to and fro as a balance does, and `turns` as a fan. Both are about z. */
  readonly moves?: 'rocks' | 'turns';
}

const pair = (left: BodyPiece, right: BodyPiece, draw: DressPiece['draw']): DressPiece[] => [
  { on: left, draw },
  { on: right, draw, mirror: -1 },
];

const DRESSES: Readonly<Record<DressId, readonly DressPiece[]>> = {
  'balance-wheel': [
    { on: 'torso', draw: balancePost },
    { on: 'torso', at: [0, 3.05, -0.72], draw: balanceWheel, moves: 'rocks' },
  ],
  'lean-fins': [{ on: 'torso', draw: leanFins }],
  'gun-tower': [{ on: 'torso', draw: gunTower }],
  relays: [{ on: 'torso', draw: relays }],
  'folded-legs': [
    ...pair('leftShin', 'rightShin', foldedShin),
    ...pair('leftFoot', 'rightFoot', foldedSole),
  ],
  runners: pair('leftFoot', 'rightFoot', runner),
  duct: [
    { on: 'head', draw: duct },
    { on: 'head', at: [0, 0.62, 0.55], draw: ductFan, moves: 'turns' },
  ],
  'range-bar': [{ on: 'head', draw: rangeBar }],
};

/**
 * What of a dress lies under a foot, as corners given by how high they are
 * and how far ahead, from the ankle: a foot with it on stands that much
 * higher, or it would be in the floor.
 */
export const SOLES: Readonly<Partial<Record<DressId, readonly Corner[]>>> = {
  'folded-legs': [
    [-0.88, -0.8],
    [-0.88, 1.5],
    [-0.05, 1.72],
  ],
  runners: [
    [-1, -2.3],
    [-1.24, -1.8],
    [-1.24, 1.3],
    [-1.12, 1.7],
    [-0.72, 2.5],
  ],
};

/** How far a balance rocks either way, in radians, and how many times a second. */
const ROCK = { reach: 1.1, rate: 1.2 };
/** How fast a fan turns, in radians a second. */
const FAN_SPEED = 7;

/** Built shapes, kept for good: every copy shares them. */
const built = new Map<DressId, readonly Baked[]>();

/** Builds a dress's shapes a little at a time, unless it has been done. */
export function* buildingDress(id: DressId): InSteps<readonly Baked[]> {
  const kept = built.get(id);
  if (kept) return kept;
  const shapes: Baked[] = [];
  // Past every seed the frames use, so that no panel line is one of theirs.
  let seed = 700 + 20 * Object.keys(DRESSES).indexOf(id);
  for (const { draw, mirror } of DRESSES[id]) {
    // Both of a pair have one seed, or they would not match.
    if (mirror !== -1) seed += 1;
    shapes.push(yield* buildingPiece(seed, draw, mirror));
  }
  const done = built.get(id) ?? shapes;
  built.set(id, done);
  return done;
}

/** One dress, hung on a body's pieces. Its skin is that body's to free. */
export class Dress {
  private readonly moving: { readonly node: Group; readonly moves: 'rocks' | 'turns' }[] = [];
  /** Its own clock, in seconds: a balance stands still when the room does. */
  private time = 0;

  constructor(
    id: DressId,
    skin: Skin,
    nodes: Readonly<Partial<Record<BodyPiece, Object3D>>>,
    options: MeshOptions = {},
  ) {
    const shapes = finish(buildingDress(id));
    DRESSES[id].forEach(({ on, at, moves }, i) => {
      const to = nodes[on];
      if (!to) return;
      const node = hang(shapes[i], skin, to, options);
      if (at) node.position.set(...at);
      if (moves) this.moving.push({ node, moves });
    });
  }

  /** Moves what moves on it by `dt` seconds. */
  pose(dt: number): void {
    this.time += dt;
    for (const { node, moves } of this.moving) {
      node.rotation.z =
        moves === 'turns'
          ? this.time * FAN_SPEED
          : ROCK.reach * Math.sin(this.time * ROCK.rate * Math.PI);
    }
  }
}
