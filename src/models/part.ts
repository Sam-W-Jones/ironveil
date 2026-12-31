import { Group, type Euler, type Object3D, type Vector3 } from 'three';
import { addMeshes, bake, type Baked, type MeshOptions } from './bake';
import type { Point } from './hull';
import { Kit, type Opening } from './kit';
import { occluding } from './occlusion';
import { ModelRandom } from './random';
import { Skin } from './skin';
import { finish, type InSteps } from './steps';

/**
 * What can move on a part. The name says how it moves, so that whoever
 * animates parts needs to know nothing else about one: `aim` tips up and
 * down, `recoil` slides back along it, `barrels` turn about z and `spin`
 * about y, `counter` turns against `spin`, `dish` pans from side to side,
 * `float` hangs in the air, `load` is what the arm lets fly and is not there
 * while it is out, and `shield` stands still but has a skin of its own, so that
 * it can flash without the rest.
 */
export type SubName =
  'aim' | 'recoil' | 'barrels' | 'spin' | 'counter' | 'dish' | 'float' | 'load' | 'shield';

/** Adds the moving pieces of a part. */
export interface SubMaker {
  /**
   * Draws a moving piece with its own kit, whose origin is the point it
   * turns about: `at` on the part, turned by `turn` at rest. It may ride `on`
   * another moving piece, and then `at` is counted from that one's origin.
   */
  (
    name: Exclude<SubName, 'recoil'>,
    at: Point,
    draw: (kit: Kit) => void,
    turn?: Point,
    on?: SubName,
  ): void;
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
  /** How fine its baked occlusion is, in model units: 0.085 unless given. Coarser suits a boss. */
  readonly cell?: number;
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

/** The muzzle that flashes for a volley, by its number: they take turns. None from none. */
export const inTurn = (muzzles: readonly Outlet[], volley: number): readonly Outlet[] =>
  muzzles.length > 0 ? [muzzles[volley % muzzles.length]] : [];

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

/** A part's shape, built and shaded now if it has not been. */
export const partShapes = (model: PartModel): BakedPart =>
  built.get(model) ?? finish(buildingPart(model));

/** Builds a part's shape a little at a time, unless it has been done. */
export function* buildingPart(model: PartModel): InSteps<BakedPart> {
  const part = built.get(model) ?? (yield* drawingPart(model));
  // Someone may have needed it, and built one of their own, in the meantime.
  const kept = built.get(model) ?? part;
  built.set(model, kept);
  return kept;
}

function* drawingPart({ seeds, form, cell }: PartModel): InSteps<BakedPart> {
  // One generator for the whole part, started again by each new kit: the
  // main kit goes on from wherever the last moving piece left it. The
  // reference does the same, so its panel lines come out where it has them.
  const random = new ModelRandom(seeds.main);
  const main = new Kit(seeds.main, random);
  const drawn: (Omit<BakedSub, 'shape'> & { kit: Kit })[] = [];
  const sub: SubMaker = (name, at, draw, turn = [0, 0, 0], on) => {
    const kit = new Kit(seeds.sub + drawn.length, random);
    drawn.push({ name, at, turn, on: on ?? null, kit });
    draw(kit);
  };
  sub.recoil = (draw) => {
    const kit = new Kit(seeds.recoil, random);
    draw(kit);
    drawn.push({ name: 'recoil', at: [0, 0, 0], turn: [0, 0, 0], on: 'aim', kit });
  };
  form(main, sub);
  yield;
  const subs: BakedSub[] = [];
  for (const { kit, ...rest } of drawn) {
    subs.push({ ...rest, shape: bake(kit) });
    yield;
  }
  const depth = (name: SubName | null): number => {
    const piece = name && drawn.find((each) => each.name === name);
    return piece ? 1 + depth(piece.on) : 0;
  };
  subs.sort((a, b) => depth(a.name) - depth(b.name));
  const part = { main: bake(main), subs };
  yield;
  yield* shading(part, cell);
  return part;
}

/** Bakes the occlusion of a part at rest, on its own: it may go on any body. */
function* shading(part: BakedPart, cell = 0.085): InSteps<void> {
  const { root, moving } = assemble(part);
  root.updateMatrixWorld(true);
  const placed = [{ geometry: part.main.geometry, place: root.matrixWorld }];
  for (const { name, shape } of part.subs) {
    const piece = moving[name];
    if (piece) placed.push({ geometry: shape.geometry, place: piece.node.matrixWorld });
  }
  yield* occluding(placed, cell, 0.9);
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
  /** What a `shield` piece wears: it follows `skin`, but flashes and glows alone. */
  readonly shieldSkin: Skin | null;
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
    this.shieldSkin = moving.shield ? new Skin(this.skin) : null;
    const hang = (shape: Baked, node: Object3D, skin = this.skin): void => {
      addMeshes(shape, skin, node, options);
      for (const nozzle of shape.nozzles) nozzles.push({ ...nozzle, node });
      for (const muzzle of shape.muzzles) muzzles.push({ ...muzzle, node });
    };
    hang(shapes.main, root);
    for (const { name, shape } of shapes.subs) {
      const own = name === 'shield' ? this.shieldSkin : null;
      hang(shape, moving[name]?.node ?? root, own ?? this.skin);
    }
    this.nozzles = nozzles;
    this.muzzles = muzzles;
  }

  /** Takes the part off whatever carries it and frees its skin. */
  dispose(): void {
    this.root.removeFromParent();
    this.skin.dispose();
    this.shieldSkin?.dispose();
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
