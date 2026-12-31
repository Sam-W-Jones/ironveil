/**
 * The mechs and their parts as 3D models, all built in code. It loads
 * three.js and nothing from Phaser, and it knows nothing of the game: the
 * stage and the refit bay decide what to show and how it moves.
 */
export { bodyShapes } from './body';
export { FRAME_FAMILIES, type BodyChoice, type FrameFamily } from './frame';
export { walkPhase } from './gait';
export type { MeshOptions } from './bake';
export { animateParts, type PartDrive } from './motion';
export type { ArmMotion, Motion, Side, WalkMotion } from './motion';
export {
  DISPLAY_SWAY,
  PART_FORMS,
  PART_IDS,
  type Carry,
  type DisplayPose,
  type PartId,
  type PartInfo,
} from './partForms';
export {
  Part,
  partShapes,
  placeOutlet,
  type MovingPiece,
  type Outlet,
  type PartModel,
  type SubName,
} from './part';
export { BODY_SLOTS, MechRig, type BodySlot } from './rig';
export { MOUNTS, type Mount } from './skeleton';
export { Skin } from './skin';
export { creep } from './skinShader';
export {
  createSoftboxEnvironment,
  createStudioLights,
  setStudioTone,
  STUDIO_ENVIRONMENT_INTENSITY,
  StudioFloor,
  studioBackground,
  type StudioLights,
} from './studio';
export { StudioComposer, type Smear } from './glow';
