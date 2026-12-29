import { Group, type Euler, type Object3D, type Vector3 } from 'three';
import { addMeshes, bake, type Baked, type MeshOptions } from './bake';
import type { Point } from './hull';
import { Kit, type Opening } from './kit';
import { occlude } from './occlusion';
import { ModelRandom } from './random';
import { Skin } from './skin';

/**
 * What can move on a part. The name says how it moves, so that whoever
 * animates parts needs to know nothing else about one: `aim` tips up and
 * down, `recoil` slides back along it, `barrels` turn about z and `spin`
 * about y, `dish` pans from side to side, and `float` hangs in the air.
 */
export type SubName = 'aim' | 'recoil' | 'barrels' | 'spin' | 'dish' | 'float';

/** Adds the moving pieces of a part. */
export interface SubMaker {
  /**
   * Draws a moving piece with its own kit, whose origin is the point it
   * turns about: `at` on the part, turned by `turn` at rest.
   */
  (name: Exclude<SubName, 'recoil'>, at: Point, draw: (kit: Kit) => void, turn?: Point): void;
  /** Draws the piece that slides back when the part fires. It rides on `aim`, from the same origin. */
  recoil(draw: (kit: Kit) => void): void;
}

/**
 * A part's whole shape as one function: draw what stands still on `main`,
 * and each moving piece through `sub`. A weapon points along +z from its
 * grip, a shoulder part stands on its base and a back part faces -z.
 */
export type PartForm = (main: Kit, sub: SubMaker) => void;

/** The seeds of a part's kits. The moving pieces count up from `sub` in the order they are added. */
export interface PartSeeds {
  readonly main: number;
  readonly sub: number;
  readonly recoil: number;
}

/** Everything needed to build a part. Keep one object for each: the baked shape is kept against it. */
export interface PartModel {
  readonly seeds: PartSeeds;
  readonly form: PartForm;
}

/** A moving piece, ready to draw. */
interface BakedSub {
  readonly name: SubName;
  readonly at: Point;
  readonly turn: Point;
  /** Which other moving piece it rides on. */
  readonly on: SubName | null;
  readonly shape: Baked;
}

interface BakedPart {
  readonly main: Baked;
  /** In an order where a piece always comes after the one it rides on. */
  readonly subs: readonly BakedSub[];
}

/** Where a part's fire or exhaust comes out, and the piece that carries the place along. */
export interface Outlet extends Opening {
  readonly node: Object3D;
}

/** A moving piece on a part, and how it stands at rest. */
export interface MovingPiece {
  readonly node: Group;
  readonly restPosition: Vector3;
  readonly restRotation: Euler;
}

/** Built parts, kept for as long as their models are. */
const built = new WeakMap<PartModel, BakedPart>();

/** The seeds the reference page gives a part: `slot` is its name there, such as 'wpR', and `tier` 0 to 2. */
export const referenceSeeds = (slot: string, tier: number): PartSeeds => ({
  main: 200 + tier * 7 + slot.charCodeAt(1) * 3 + slot.charCodeAt(2),
  sub: 300 + tier * 9,
  recoil: 400 + tier,
});

/** Builds a part's shape and bakes its shading, unless it has been done. Call it while loading. */
export function partShapes(model: PartModel): BakedPart {
  let part = built.get(model);
  if (!part) {
    part = buildPart(model);
    built.set(model, part);
  }
  return part;
}

function buildPart({ seeds, form }: PartModel): BakedPart {
  // One generator for the whole part, started again by each new kit: the
  // main kit goes on from wherever the last moving piece left it. The
  // reference does the same, so its panel lines come out where it has them.
  const random = new ModelRandom(seeds.main);
  const main = new Kit(seeds.main, random);
  const drawn: (Omit<BakedSub, 'shape'> & { kit: Kit })[] = [];
  const sub: SubMaker = (name, at, draw, turn = [0, 0, 0]) => {
    const kit = new Kit(seeds.sub + drawn.length, random);
    drawn.push({ name, at, turn, on: null, kit });
    draw(kit);
  };
  sub.recoil = (draw) => {
    const kit = new Kit(seeds.recoil, random);
    draw(kit);
    drawn.push({ name: 'recoil', at: [0, 0, 0], turn: [0, 0, 0], on: 'aim', kit });
  };
  form(main, sub);
  const subs = drawn
    .map(({ kit, ...rest }): BakedSub => ({ ...rest, shape: bake(kit) }))
    .sort((a, b) => Number(a.on !== null) - Number(b.on !== null));
  const part = { main: bake(main), subs };
  shade(part);
  return part;
}

/** Bakes the occlusion of a part at rest, on its own: it may go on any body. */
function shade(part: BakedPart): void {
  const { root, moving } = assemble(part);
  root.updateMatrixWorld(true);
  const placed = [{ geometry: part.main.geometry, place: root.matrixWorld }];
  for (const { name, shape } of part.subs) {
    const piece = moving[name];
    if (piece) placed.push({ geometry: shape.geometry, place: piece.node.matrixWorld });
  }
  occlude(placed, 0.085, 0.9);
}

/** The groups a part's pieces hang on, at rest. */
function assemble(part: BakedPart) {
  const root = new Group();
  const moving: Partial<Record<SubName, MovingPiece>> = {};
  for (const { name, at, turn, on } of part.subs) {
    const node = new Group();
    node.position.set(...at);
    node.rotation.set(...turn);
    ((on && moving[on]?.node) ?? root).add(node);
    moving[name] = {
      node,
      restPosition: node.position.clone(),
      restRotation: node.rotation.clone(),
    };
  }
  return { root, moving };
}

/**
 * One copy of a part. Add `root` to one of a rig's mounts. Its shape is
 * shared between copies; its skin is its own, so it lights up and goes dark
 * alone.
 */
export class Part {
  readonly root: Group;
  readonly skin = new Skin();
  /** The pieces that move, by how they do. Most parts have none, and none has every kind. */
  readonly moving: Readonly<Partial<Record<SubName, MovingPiece>>>;
  readonly nozzles: readonly Outlet[];
  readonly muzzles: readonly Outlet[];

  constructor(model: PartModel, options: MeshOptions = {}) {
    const shapes = partShapes(model);
    const { root, moving } = assemble(shapes);
    this.root = root;
    this.moving = moving;
    const nozzles: Outlet[] = [];
    const muzzles: Outlet[] = [];
    const hang = (shape: Baked, node: Object3D): void => {
      addMeshes(shape, this.skin, node, options);
      for (const nozzle of shape.nozzles) nozzles.push({ ...nozzle, node });
      for (const muzzle of shape.muzzles) muzzles.push({ ...muzzle, node });
    };
    hang(shapes.main, root);
    for (const { name, shape } of shapes.subs) hang(shape, moving[name]?.node ?? root);
    this.nozzles = nozzles;
    this.muzzles = muzzles;
  }

  /** Takes the part off whatever carries it and frees its skin. */
  dispose(): void {
    this.root.removeFromParent();
    this.skin.dispose();
  }
}

/**
 * Writes where an outlet is in the world, and the way it points, into the
 * two vectors given. It brings the transforms above it up to date first, so
 * it can be called right after a pose, before anything is drawn.
 */
export function placeOutlet(outlet: Outlet, position: Vector3, direction: Vector3): void {
  const { node } = outlet;
  node.updateWorldMatrix(true, false);
  position.copy(outlet.at).applyMatrix4(node.matrixWorld);
  direction.copy(outlet.direction).transformDirection(node.matrixWorld);
}
