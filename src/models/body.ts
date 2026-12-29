import { bake, type Baked } from './bake';
import { foreArm, hand, upperArm } from './forms/arms';
import { foot } from './forms/foot';
import { pelvis, shin, thigh } from './forms/legs';
import { FRAMES, handScale, type FrameFamily } from './frame';
import type { Point } from './hull';
import { Kit } from './kit';
import { occlude } from './occlusion';
import { BODY_PIECES, Skeleton, type BodyPiece } from './skeleton';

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
export function bodyShapes(family: FrameFamily): BodyShapes {
  let shapes = baked.get(family);
  if (!shapes) {
    shapes = buildBody(family);
    baked.set(family, shapes);
  }
  return shapes;
}

/** Builds a family's body afresh. Use `bodyShapes`, which keeps it. */
export function buildBody(family: FrameFamily): BodyShapes {
  const frame = FRAMES[family];
  const shapes = drawPieces(family);
  const skeleton = new Skeleton({ core: family, legs: family, head: family });
  skeleton.pose(0, true);
  skeleton.root.updateMatrixWorld(true);
  const placed = BODY_PIECES.map((piece) => ({
    geometry: shapes[piece].geometry,
    place: skeleton.nodes[piece].matrixWorld,
  }));
  occlude(placed, frame.cell);
  return shapes;
}

function drawPieces(family: FrameFamily): BodyShapes {
  const { seed, torso, legs, head } = FRAMES[family];
  const piece = (number: number, draw: (kit: Kit) => void): Baked => {
    const kit = new Kit(seed + number);
    draw(kit);
    return bake(kit);
  };
  // Limbs are drawn once, thickened to suit the frame, and mirrored for the right.
  const scaled = (number: number, scale: Point | number, draw: (kit: Kit) => void): Baked =>
    piece(number, (kit) => kit.at([0, 0, 0], 0, () => draw(kit), scale));
  const mirrored = (number: number, scale: Point | number, draw: (kit: Kit) => void): Baked =>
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
