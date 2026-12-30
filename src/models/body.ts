import { bake, type Baked } from './bake';
import { foreArm, hand, upperArm } from './forms/arms';
import { foot } from './forms/foot';
import { pelvis, shin, thigh } from './forms/legs';
import { FRAMES, handScale, type FrameFamily } from './frame';
import type { Point } from './hull';
import { Kit } from './kit';
import { occluding } from './occlusion';
import { BODY_PIECES, Skeleton, type BodyPiece } from './skeleton';
import { finish, type InSteps } from './steps';

/** One family's whole body, piece by piece. */
export type BodyShapes = Readonly<Record<BodyPiece, Baked>>;

const baked = new Map<FrameFamily, BodyShapes>();

/**
 * A family's pieces, built and shaded the first time they are asked for and
 * shared by every mech after that. Building one takes about a quarter of a
 * second, so ask for each family while a loading screen is up.
 *
 * The baked shading comes from the family's own body at rest. A core on
 * another family's legs keeps it: only the waist and the neck differ, which
 * nobody sees, and a mixed body then costs nothing.
 */
export const bodyShapes = (family: FrameFamily): BodyShapes =>
  baked.get(family) ?? finish(buildingBody(family));

/** Builds a family's pieces a little at a time, unless it has been done. */
export function* buildingBody(family: FrameFamily): InSteps<BodyShapes> {
  const shapes = baked.get(family) ?? (yield* buildBody(family));
  // Someone may have needed them, and built a set of their own, in the meantime.
  const kept = baked.get(family) ?? shapes;
  baked.set(family, kept);
  return kept;
}

/** Builds a family's body afresh. Use `bodyShapes`, which keeps it. */
export function* buildBody(family: FrameFamily): InSteps<BodyShapes> {
  const frame = FRAMES[family];
  const shapes = {} as Record<BodyPiece, Baked>;
  const draw = drawPieces(family);
  for (const piece of BODY_PIECES) {
    shapes[piece] = draw[piece]();
    yield;
  }
  const skeleton = new Skeleton({ core: family, legs: family, head: family });
  skeleton.pose(0, true);
  skeleton.root.updateMatrixWorld(true);
  const placed = BODY_PIECES.map((piece) => ({
    geometry: shapes[piece].geometry,
    place: skeleton.nodes[piece].matrixWorld,
  }));
  yield* occluding(placed, frame.cell);
  return shapes;
}

/** How to draw each piece. Each has a seed of its own, so their order changes nothing. */
function drawPieces(family: FrameFamily): Readonly<Record<BodyPiece, () => Baked>> {
  const { seed, torso, legs, head } = FRAMES[family];
  type Drawing = () => Baked;
  const piece =
    (number: number, draw: (kit: Kit) => void): Drawing =>
    () => {
      const kit = new Kit(seed + number);
      draw(kit);
      return bake(kit);
    };
  // Limbs are drawn once, thickened to suit the frame, and mirrored for the right.
  const scaled = (number: number, scale: Point | number, draw: (kit: Kit) => void): Drawing =>
    piece(number, (kit) => kit.at([0, 0, 0], 0, () => draw(kit), scale));
  const mirrored = (number: number, scale: Point | number, draw: (kit: Kit) => void): Drawing =>
    piece(number, (kit) =>
      kit.at([0, 0, 0], 0, () => kit.at([0, 0, 0], 0, () => draw(kit), scale), [-1, 1, 1]),
    );
  const limb: Point = [torso.limb, 1, torso.limb];
  const drawPauldron = (kit: Kit): void => torso.pauldron(kit, torso.number);
  const drawUpper = (kit: Kit): void => upperArm(kit, torso.upperArm);
  const drawFore = (kit: Kit): void => foreArm(kit, torso.foreArm, torso.guarded);
  const drawShin = (kit: Kit): void => shin(kit, legs.shin, legs.girth, legs.shinStyle);
  const drawFoot = (kit: Kit): void => foot(kit, legs.ankle, legs.foot, legs.spurred);
  const drawThigh =
    (number: string | null) =>
    (kit: Kit): void =>
      thigh(kit, legs.thigh, legs.girth, number);
  return {
    torso: scaled(1, [torso.width, 1, Math.sqrt(torso.width)], torso.build),
    head: piece(2, head.build),
    pelvis: piece(3, (kit) => pelvis(kit, legs.width, legs.hip)),
    leftPauldron: scaled(4, torso.pauldronScale, drawPauldron),
    rightPauldron: mirrored(5, torso.pauldronScale, drawPauldron),
    leftUpperArm: scaled(6, limb, drawUpper),
    rightUpperArm: mirrored(7, limb, drawUpper),
    leftForeArm: scaled(8, limb, drawFore),
    rightForeArm: mirrored(9, limb, drawFore),
    leftHand: scaled(10, handScale(torso), hand),
    rightHand: mirrored(11, handScale(torso), hand),
    leftThigh: piece(12, drawThigh(legs.number)),
    rightThigh: mirrored(13, 1, drawThigh(null)),
    leftShin: piece(14, drawShin),
    rightShin: mirrored(15, 1, drawShin),
    leftFoot: piece(16, drawFoot),
    rightFoot: mirrored(17, 1, drawFoot),
  };
}
