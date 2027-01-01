import * as z from 'zod';

/**
 * What a scripted scene throws about, plays and says as it goes: its cues.
 * Times and lengths are as in sceneSchemas.ts, which has the rest of a scene.
 */

/** A share of the scene, from 0 to 1. */
export const at = z.number().min(0).max(1);
/** Degrees. */
export const turn = z.number().min(-720).max(720);
/** A spot by its distance from the mark: to the side, up, and ahead. */
export const PointSchema = z.tuple([z.number(), z.number(), z.number()]);

/** Who may be in a scene: your mech, the room's boss, and the second of a pair. */
export const ACTORS = ['mech', 'boss', 'second'] as const;
export type Actor = (typeof ACTORS)[number];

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
  'hum',
  'settle',
  // One of its own for each boss.
  'gate',
  'engine',
  'wires',
  'turning',
  'waking',
  'blades',
] as const;
export type SceneSound = (typeof SCENE_SOUNDS)[number];

/** `legs` keeps a cue for a mech that is let down on a cushion of its own jets, or for one that strikes the floor with what it stands on. */
const cue = <K extends string, T extends z.core.$ZodLooseShape>(kind: K, shape: T) =>
  z.strictObject({
    kind: z.literal(kind),
    at,
    legs: z.enum(['cushioned', 'touching']).optional(),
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
  /** The mech's own thrusters, with all they have, for as long as it lasts: see scenes/sceneJets.ts. */
  cue('jets', { until: at, power: at }),
  /** A flash of light on the floor and on all that stands on it. */
  cue('flash', { ...where, until: at, reach: z.number().positive(), strength: at }),
  /** A steady light somewhere, that comes and goes softly: the room has one lamp to lend, so the strongest is seen. */
  cue('lamp', {
    ...where,
    until: at,
    /** How long it takes to come on, as a share of the scene. Left out, it is quick. */
    comes: at.optional(),
    reach: z.number().positive(),
    strength: z.number().positive(),
    color: z
      .string()
      .regex(/^#[0-9a-f]{6}$/)
      .optional(),
  }),
  /** Takes this much of the room's own light away for a while. What gives light of its own is left. */
  cue('dark', { until: at, depth: at }),
  /**
   * A line of light, strung from beside a spot to the first wall or cover the
   * way of `way`, in degrees from the scene's forward, where it is fixed
   * `high` over the floor. It is `out` from the spot at its near end. From
   * `slack` on it hangs, falls and goes out.
   */
  cue('line', {
    ...where,
    until: at.optional(),
    way: turn,
    out: z.number().min(0).default(0),
    high: z.number().positive(),
    slack: at.optional(),
    strength: z.number().positive().default(1),
  }),
  /**
   * The blow a landing is about. What stands loose within `reach` of it jumps,
   * the nearest first, and whoever else waits for it is told: see `struck` in
   * src/game/cutscenes.ts.
   */
  cue('blow', { ...where, strength: at.default(1), reach: z.number().positive().default(36) }),
  /**
   * The floor gives way round a spot: its plates tip up at the rim, as far out
   * as `reach`, and settle, and one piece stands on its edge until `until`,
   * and falls over. They lie flat again by the time the camera is home.
   */
  cue('floor', { ...where, until: at, reach: z.number().positive(), high: z.number().positive() }),
  /**
   * Loose scraps on the floor, within `reach` of the mark. From `at` on they
   * run outward as if blown, until the scene's blow throws what is left.
   */
  cue('scraps', { until: at, count: z.int().min(1).max(60), reach: z.number().positive() }),
  /** The night outside, over the walls, until the camera is on its way back over the room: the cloud, and the town the launch fell to. */
  cue('night', { until: at }),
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
