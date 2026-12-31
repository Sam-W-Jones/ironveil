import * as z from 'zod';

/**
 * The scripted scenes: landings now, and the bosses' entrances and ends. A
 * scene is data, played by src/stage/scenes, and never touches the
 * simulation.
 *
 * Times (`at`, `until`) are shares of the scene, from 0 to 1, so that a
 * scene keeps its shape at any length. Lengths of space are in model units:
 * a mech stands about ten tall. Turns are in degrees.
 *
 * Directions go by the scene's own forward: the way the mech travels to its
 * mark, or, where it comes straight down, the way it faces. `ahead` and
 * `side` (its own left) are counted along that from the mark, which is where
 * the simulation has it.
 */

const at = z.number().min(0).max(1);
const turn = z.number().min(-720).max(720);
/** A spot by its distance from the mark: to the side, up, and ahead. */
const PointSchema = z.tuple([z.number(), z.number(), z.number()]);

/**
 * How something goes from one key to the next: in a straight line, faster
 * and faster as in a fall, slower and slower, both, all at once as in a
 * blow, past the mark and back, or not at all until the key comes.
 */
export const EASES = ['line', 'fall', 'brake', 'smooth', 'hit', 'spring', 'jump'] as const;
export type Ease = (typeof EASES)[number];
const ease = z.enum(EASES).default('smooth');

const some = <T extends z.core.$ZodLooseShape>(shape: T) => z.strictObject(shape).partial();

const ArmSchema = some({
  ...{ aim: at, raise: turn, out: turn, turn, bend: turn },
  ...{ plant: at, spotOut: z.number(), spotUp: z.number(), spotAhead: z.number() },
});
const LegSchema = some({ ahead: z.number(), out: z.number(), up: z.number(), toe: turn });

/** What a pose changes of how a body stands: see src/models/act.ts, which says what each number does. */
const ActSchema = some({
  hips: some({
    ...{ down: z.number(), ahead: z.number(), side: z.number() },
    ...{ nod: turn, tip: turn, turn },
  }),
  chest: some({ nod: turn, tip: turn, turn }),
  head: some({ nod: turn, turn }),
  leftArm: ArmSchema,
  rightArm: ArmSchema,
  leftLeg: LegSchema,
  rightLeg: LegSchema,
});
export type PoseChange = z.infer<typeof ActSchema>;

/** The bodies a pose may be put another way for: knees that bend backward, legs that float, and four legs. */
export const STANCES = ['reversed', 'floating', 'four'] as const;
export type StanceKind = 'plain' | (typeof STANCES)[number];

/** One pose, and what is different about it on other legs. */
export const PoseSchema = z.strictObject({
  ...ActSchema.shape,
  reversed: ActSchema.optional(),
  floating: ActSchema.optional(),
  four: ActSchema.optional(),
});
export type PoseDef = z.infer<typeof PoseSchema>;

/** Where an actor is at one time. What a key leaves out is 0, not what the last key had. */
export const PathKeySchema = z.strictObject({
  at,
  ahead: z.number().default(0),
  side: z.number().default(0),
  /** How high its feet are off the floor. */
  up: z.number().default(0),
  /** 1 to face the scene's forward, 0 to face as the simulation has it. */
  along: at.default(0),
  turn: turn.default(0),
  /** Turns the whole body over, about its middle: forward, and to its left. */
  pitch: turn.default(0),
  roll: turn.default(0),
  /** Whether it is out of sight until the next key, as in a pod. */
  hidden: z.boolean().default(false),
  /** Whether it walks here from the last key, rather than be carried. */
  walk: z.boolean().default(false),
  ease,
});
export type PathKey = z.infer<typeof PathKeySchema>;

export const PoseKeySchema = z.strictObject({ at, pose: z.string(), ease });
export type PoseKey = z.infer<typeof PoseKeySchema>;

/** How a machine holds itself, and its lights: for a boss that is not a mech. */
export const MachineKeySchema = z.strictObject({
  at,
  /** 0 stands, 1 is a full crouch, and more lies on the floor. */
  crouch: z.number().min(-1).max(6).default(0),
  nod: turn.default(0),
  tip: turn.default(0),
  /** Turns the head, or whatever turns on it. */
  head: turn.default(0),
  /** How much of its own lights are lit, and how much its hot parts glow. */
  lights: at.default(1),
  glow: at.default(0),
  /** How much of it is there, from the floor up: 0 hides it. */
  shown: at.default(1),
  ease,
});
export type MachineKey = z.infer<typeof MachineKeySchema>;

export const PartSchema = z.strictObject({
  path: z.array(PathKeySchema).default([]),
  /** For a mech: named poses. */
  pose: z.array(PoseKeySchema).default([]),
  /** For any other machine. */
  machine: z.array(MachineKeySchema).default([]),
});
export type PartDef = z.infer<typeof PartSchema>;

/** Who may be in a scene: your mech, the room's boss, and the second of a pair. */
export const ACTORS = ['mech', 'boss', 'second'] as const;
export type Actor = (typeof ACTORS)[number];

/** Things a scene brings with it, by the shapes in src/models/forms/scenery.ts. */
export const PROPS = ['pod'] as const;
export type PropId = (typeof PROPS)[number];

const PropSchema = z.strictObject({
  prop: z.enum(PROPS),
  path: z.array(PathKeySchema).min(1),
  /** When its sides come off, and when what is left of it burns away. */
  opens: at,
  gone: z.tuple([at, at]),
});
export type PropDef = z.infer<typeof PropSchema>;

/** A place on an actor, or the mark itself. A mirrored scene swaps left and right. */
export const SPOTS = [
  'mark',
  'feet',
  'leftFoot',
  'rightFoot',
  'leftHand',
  'rightHand',
  'chest',
  'head',
  'prop',
] as const;
export type Spot = (typeof SPOTS)[number];

/** Where a cue happens. */
const where = {
  who: z.enum(ACTORS).default('mech'),
  on: z.enum(SPOTS).default('mark'),
  /** Moved from there by this much. */
  by: PointSchema.default([0, 0, 0]),
};

/** The sounds a scene may play: each has its numbers in src/config/sceneTuning.ts. */
export const SCENE_SOUNDS = [
  'fall',
  'jets',
  'thud',
  'crunch',
  'scrape',
  'clang',
  'grind',
  'bolts',
  'rubble',
  'servo',
] as const;
export type SceneSound = (typeof SCENE_SOUNDS)[number];

/** `legs` keeps a cue for a mech whose legs float over the floor, or for one whose feet touch it. */
const cue = <K extends string, T extends z.core.$ZodLooseShape>(kind: K, shape: T) =>
  z.strictObject({
    kind: z.literal(kind),
    at,
    legs: z.enum(['floating', 'touching']).optional(),
    ...shape,
  });

export const CueSchema = z.discriminatedUnion('kind', [
  /**
   * Dust: a ring that rolls out along the floor, a puff, or a wake left
   * behind, for as long as it lasts. `reach` is how far it goes and `size`
   * how large its puffs grow.
   */
  cue('dust', {
    ...where,
    shape: z.enum(['ring', 'puff', 'wake']),
    until: at.optional(),
    count: z.int().min(1).max(200),
    reach: z.number().min(0),
    size: z.number().positive(),
    /** How thick it is, and how high it is thrown. */
    thick: at.default(0.5),
    lift: z.number().default(0.6),
  }),
  /** Sparks, or with `stone` chips of the floor. With `until`, `count` is how many a second. */
  cue('sparks', {
    ...where,
    until: at.optional(),
    count: z.number().min(1).max(600),
    speed: z.number().positive(),
    spread: z.number().min(0).max(1).default(0.6),
    toward: PointSchema.default([0, 1, 0]),
    stone: z.boolean().default(false),
  }),
  /** Fire from under the mech and from its back part's nozzles, for as long as it lasts. */
  cue('jets', { until: at, power: at }),
  /** A flash of light on the floor and on all that stands on it. */
  cue('flash', { ...where, until: at, reach: z.number().positive(), strength: at }),
  /** Shakes the camera, dying away. It comes a little after the light, as the ground carries it. */
  cue('shake', { strength: at }),
  cue('sound', { sound: z.enum(SCENE_SOUNDS) }),
  /** What stays on the floor. A gouge is drawn along the way its owner slides until `until`, `reach` wide. */
  cue('mark', {
    ...where,
    until: at.optional(),
    mark: z.enum(['scorch', 'crack', 'gouge']),
    reach: z.number().positive(),
    dark: at.default(0.7),
  }),
  /** Pieces of the roof, which strike the floor from `at` to `until`, within `reach` of the mark. */
  cue('roof', { until: at, count: z.int().min(1).max(24), reach: z.number().positive() }),
  /** Words at the foot of the picture, such as a boss's name and what it is. */
  cue('caption', { until: at, text: z.string().min(1), under: z.string().optional() }),
]);
export type CueDef = z.infer<typeof CueSchema>;
export type CueOf<K extends CueDef['kind']> = Extract<CueDef, { kind: K }>;

const LookShape = {
  /** Where the camera stands round what it looks at: 0 ahead of the mech and looking back at it, 90 on its left, 180 behind it. */
  round: turn,
  /** How far over the floor's level it stands: 0 looks along the floor, 90 straight down. */
  over: z.number().min(-20).max(89),
  /** How much of the scene its height takes in, in model units, at the distance of what it looks at. */
  frame: z.number().positive(),
  /** Its lens: a wide one, 60 or more, stands close, and a long one, 15, far off. */
  lens: z.number().min(5).max(90),
  /** What it looks at, from the place of the shot's `who`. */
  look: PointSchema,
  /** Leans the picture over. */
  tilt: turn,
};
const LookSchema = z.strictObject({ ...LookShape, tilt: turn.default(0) });
export type LookDef = z.infer<typeof LookSchema>;

/**
 * One shot: how the camera sees the scene from `at` on, until the next one
 * cuts in. It goes from `from` to `to`, which gives only what changes, over
 * the whole of the shot. A shot that is `home` goes from where the last one
 * ended to the view the fight is seen from.
 */
export const ShotSchema = z.union([
  z.strictObject({
    at,
    from: LookSchema,
    to: some(LookShape).optional(),
    ease,
    /** How much of the actor's way the camera goes along with: 0 stands still, 1 keeps it in place. */
    follow: at.default(0),
    who: z.enum(ACTORS).default('mech'),
    /** Whether it is one of the shots shown, without moving, to those who asked for less movement. */
    still: z.boolean().default(true),
  }),
  z.strictObject({ at, home: z.literal(true), ease }),
]);
export type ShotDef = z.infer<typeof ShotSchema>;

export const SCENE_KINDS = ['landing', 'entrance', 'end'] as const;
export type SceneKind = (typeof SCENE_KINDS)[number];

export const SceneSchema = z.strictObject({
  id: z.string().min(1),
  kind: z.enum(SCENE_KINDS),
  /** What it is, in a few words. The game does not show it. */
  name: z.string().min(1),
  /** Its length, as a multiple of what the tuning gives its kind. */
  length: z.number().positive().default(1),
  /** The boss it belongs to, for an entrance or an end. */
  boss: z.string().optional(),
  /** Where a scene cut short begins, for one seen before. */
  brief: at.default(0),
  /** For an end: when the boss begins to come apart, and when it is done. The bursts between keep their own spacing. */
  falls: z.tuple([at, at]).optional(),
  /** The way the mech travels, in degrees from the way it will face, or `wall` for straight away from the nearest wall. */
  forward: z.union([turn, z.literal('wall')]).default(0),
  /** The legs it does not suit. */
  unfit: z.array(z.enum(STANCES)).default([]),
  /** The arm that does the work: the scene is mirrored if that gives the job to a hand with no gun in it. */
  hand: z.enum(['left', 'right']).optional(),
  /** How much one showing differs from the next: the way it travels, where the camera stands, and how fast it goes. */
  vary: z.strictObject({
    forward: z.number().min(0).max(180).default(0),
    round: z.number().min(0).max(90).default(0),
    pace: z.number().min(0).max(0.3).default(0),
    mirror: z.boolean().default(true),
  }),
  cast: z.partialRecord(z.enum(ACTORS), PartSchema),
  props: z.array(PropSchema).default([]),
  shots: z.array(ShotSchema).min(1),
  cues: z.array(CueSchema).default([]),
});
export type SceneDef = z.infer<typeof SceneSchema>;

export const SceneFileSchema = z.strictObject({
  poses: z.record(z.string(), PoseSchema),
  scenes: z.array(SceneSchema),
});
