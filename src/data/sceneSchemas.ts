import * as z from 'zod';
import { FORM_IDS } from './modelIds';
import { ACTORS, at, CueSchema, PointSchema, turn } from './sceneCues';

export * from './sceneCues';

/**
 * The scripted scenes: landings, and the bosses' entrances and ends. A scene
 * is data, played by src/stage/scenes, and never touches the simulation.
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
const LegSchema = some({ ahead: z.number(), out: z.number(), up: z.number(), toe: turn, turn });

/** What a pose changes of how a body stands: see src/models/act.ts, which says what each number does. */
const ActSchema = some({
  hips: some({
    ...{ down: z.number(), ahead: z.number(), side: z.number() },
    ...{ nod: turn, tip: turn, turn },
  }),
  chest: some({ nod: turn, tip: turn, turn }),
  head: some({ nod: turn, tip: turn, turn }),
  leftArm: ArmSchema,
  rightArm: ArmSchema,
  leftLeg: LegSchema,
  rightLeg: LegSchema,
  base: some({ spread: z.number(), gather: at, nose: turn, up: z.number() }),
});
export type PoseChange = z.infer<typeof ActSchema>;

/** The bodies a pose may be put another way for: knees that bend backward, four legs, six, and tracks. */
export const STANCES = ['reversed', 'four', 'six', 'tracks'] as const;
export type StanceKind = 'plain' | (typeof STANCES)[number];

/** One pose, and what is different about it on other legs. */
export const PoseSchema = z.strictObject({
  ...ActSchema.shape,
  reversed: ActSchema.optional(),
  four: ActSchema.optional(),
  six: ActSchema.optional(),
  tracks: ActSchema.optional(),
});
export type PoseDef = z.infer<typeof PoseSchema>;

/** Where an actor is at one time. What a key leaves out is 0, not what the last key had. */
export const PathKeySchema = z.strictObject({
  at,
  ahead: z.number().default(0),
  side: z.number().default(0),
  /** How high its feet are off the floor. */
  up: z.number().default(0),
  /** For the second of a pair: 1 counts all this from the mark rather than from its own place, and less is part of the way there. */
  joined: at.default(0),
  /** 1 to face the scene's forward, 0 to face as the simulation has it. */
  along: at.default(0),
  /** 1 to face what the scene is about, from wherever it stands: your mech, as a boss comes. */
  faces: at.default(0),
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

/** The pose that is not in the file: your own mech's, with the parts it has, as a mirror before it would show it. */
export const YOURS = 'yours';

/** How a machine holds itself, and its lights. */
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
  /** Which of its lamps are lit, from this share of its height up to that one: they can come on, or go out, from the floor up. */
  litFrom: at.default(0),
  litTo: at.default(1),
  /** For one on a base in the floor: how far what turns on that has gone down into it. */
  sunk: z.number().min(0).default(0),
  ease,
});
export type MachineKey = z.infer<typeof MachineKeySchema>;

export const PartSchema = z.strictObject({
  path: z.array(PathKeySchema).default([]),
  /** For a mech: named poses. */
  pose: z.array(PoseKeySchema).default([]),
  /** For any other machine. Your own mech, or a boss that is one, has only its lights and its glow from here. */
  machine: z.array(MachineKeySchema).default([]),
  /** When your own mech goes up on its thrusters, if it flies. Left out, it does so once the scene is over. */
  lifts: at.optional(),
});
export type PartDef = z.infer<typeof PartSchema>;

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
const OtherLookSchema = some({ from: some(LookShape), to: some(LookShape) });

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
    /** How much of the actor's way it turns to look along, from where it stands: 1 keeps its eye on it. */
    turns: at.default(0),
    who: z.enum(ACTORS).default('mech'),
    /**
     * For an entrance or an end, someone the shot takes in beside the boss:
     * `look` is then from halfway between their places, `round` from the way
     * from the boss to the other, and `frame` the least it takes in.
     */
    beside: z.enum(['mech', 'second']).optional(),
    /** Another way to see the same, which half of the showings take, with every other shot that has one. */
    or: OtherLookSchema.optional(),
    /** What is another way with your mech on other legs: six are far wider than two, and tracks hide what is behind them. */
    six: OtherLookSchema.optional(),
    four: OtherLookSchema.optional(),
    tracks: OtherLookSchema.optional(),
    reversed: OtherLookSchema.optional(),
    /** The same for one on two legs with something long in its hands, or tall on its shoulders, which would be out of the picture: see `long` in the file. */
    long: OtherLookSchema.optional(),
    /** Whether it is one of the shots shown, without moving, to those who asked for less movement. */
    still: z.boolean().default(true),
    /** Whether it is short on purpose, for a blow. Any other has to last long enough to be seen: see scenePace.ts. */
    blow: z.boolean().default(false),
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
  /** How dull every plate is made while it is seen from near: 0 is as polished as in the fight. Some turn so in the light that they would glint. */
  matte: at.default(0),
  /** Whether it is how every run begins: it plays in the first room of a run, and in no other. */
  first: z.boolean().default(false),
  /** The landing it is too much like to come next after. */
  like: z.string().optional(),
  /** For an end: when the boss begins to come apart, and when it is done. The bursts between keep their own spacing. */
  falls: z.tuple([at, at]).optional(),
  /** The same for the second of a pair. Left out, both go at once. */
  secondFalls: z.tuple([at, at]).optional(),
  /**
   * The way the mech travels, in degrees from the way it will face; or `wall`
   * for straight away from the nearest wall, `door` for the same from across a
   * door if there is room there, `mech` for straight at your mech, and
   * `second` for the way from the second of a pair to the first.
   */
  forward: z.union([turn, z.enum(['wall', 'door', 'mech', 'second'])]).default(0),
  /** The legs it does not suit. */
  unfit: z.array(z.enum(STANCES)).default([]),
  /** The arm that does the work: the scene is mirrored if that gives the job to a hand with no gun in it, or with one rather than a blade or a shield. If both hands have those, no hand is planted. */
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
  /** The weapons so long or so tall that a close shot would cut them off: with one, a shot that says how is seen as its `long`. */
  long: z.array(z.enum(FORM_IDS)).default([]),
  poses: z.record(z.string(), PoseSchema),
  scenes: z.array(SceneSchema),
});
