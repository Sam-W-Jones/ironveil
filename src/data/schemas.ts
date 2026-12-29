import * as z from 'zod';
import { MAX_PIERCE, MIN_BLOCK_SIZE } from '../sim/limits';
import { FORM_IDS, FRAME_IDS, MACHINE_IDS } from './modelIds';

/**
 * Shapes of the game's content files (architecture rule 4). Every file in
 * src/data is checked against these when the game loads, so a typo or a
 * missing field stops the game with a clear console error instead of
 * misbehaving quietly. Strict objects reject unknown keys for the same reason.
 *
 * The types the rest of the game uses come from these schemas, so a schema
 * and its type can never disagree.
 */

/** An axis-aligned rectangle in room coordinates, in pixels. */
export const RectSchema = z.strictObject({
  x: z.number(),
  y: z.number(),
  w: z.number().positive(),
  h: z.number().positive(),
});
export type Rect = z.infer<typeof RectSchema>;

/** A point in room coordinates, in pixels. */
export const PointSchema = z.strictObject({ x: z.number(), y: z.number() });
export type Point = z.infer<typeof PointSchema>;

/** A bullet pattern: one emitter firing volleys (the handover's PatternDef). */
export const PatternDefSchema = z
  .strictObject({
    id: z.string().min(1),
    bulletsPerVolley: z.int().min(1),
    /** Total arc in degrees; 360 is a full ring. */
    spreadDeg: z.number().min(0).max(360),
    /** Pixels per second. */
    speed: z.number().positive(),
    /** Rotates the emitter between volleys. */
    spinDegPerSec: z.number().default(0),
    volleys: z.int().min(1),
    volleyIntervalMs: z.number().min(0),
    aim: z.enum(['player', 'fixed', 'random']),
    bulletRadius: z.number().positive(),
    /** Added in Phase 1: armour pips or health removed per hit. */
    damage: z.int().min(1).default(1),
    /** Phantom bullets arrive in Phase 5, so only 'normal' is accepted for now. */
    kind: z.enum(['normal']).default('normal'),
    /**
     * Added in Phase 2: how far each bullet flies from the end of the gun, in
     * pixels, before it fades out. No limit when left out.
     */
    range: z.number().positive().optional(),
    /**
     * Added in Phase 2: how many enemies each of your bullets passes through
     * before one stops it. It hits each enemy once. Enemy bullets ignore it.
     */
    pierce: z.int().min(0).max(MAX_PIERCE).default(0),
  })
  .refine((p) => p.bulletsPerVolley === 1 || p.spreadDeg > 0, {
    message: 'several bullets per volley need a spread above 0, or they would overlap',
  })
  .refine((p) => p.volleys === 1 || p.volleyIntervalMs > 0, {
    message: 'several volleys need an interval above 0, or they would overlap',
  });
export type PatternDef = z.infer<typeof PatternDefSchema>;

/** An enemy type (the handover's EnemyDef). */
export const EnemyDefSchema = z.strictObject({
  id: z.string().min(1),
  name: z.string().min(1),
  health: z.number().positive(),
  radius: z.number().positive(),
  /** Pixels per second. */
  moveSpeed: z.number().min(0),
  /** Only the Husk's behaviour exists so far; the others arrive with their enemies. */
  behaviour: z.enum(['chase']),
  /** Added in Phase 1: the distance, in pixels, a chasing enemy stops at. */
  preferredRange: z.number().min(0),
  /** Added in Phase 1: armour pips lost when its body touches your cockpit. */
  contactDamage: z.int().min(0).default(1),
  /** Fired in order, each followed by its cooldown. */
  patterns: z
    .array(z.strictObject({ patternId: z.string().min(1), cooldownMs: z.number().min(0) }))
    .min(1),
  /** What it is drawn as. The hit circle is `radius` alone, whatever the model. */
  model: z.strictObject({
    machine: z.enum(MACHINE_IDS),
    /** Its size, 1 being as drawn. */
    scale: z.number().positive().default(1),
    /** Paints its armour, as #rrggbb. White leaves it graphite. */
    tint: z
      .string()
      .regex(/^#[0-9a-f]{6}$/i)
      .default('#ffffff'),
  }),
});
export type EnemyDef = z.infer<typeof EnemyDefSchema>;

// The smallest blocks allowed: see src/sim/limits.ts for why.
export { MIN_BLOCK_SIZE };

/**
 * One room: its size, the thickness of the walls around its edge, the cover
 * blocks inside and where the player starts. The handover leaves room data to Phase 3, so this is a
 * small shape of our own that Phase 3's room templates may replace.
 */
export const RoomDefSchema = z
  .strictObject({
    id: z.string().min(1),
    width: z.number().positive(),
    height: z.number().positive(),
    wallThickness: z.number().min(MIN_BLOCK_SIZE),
    cover: z.array(RectSchema),
    /** Added in Phase 1: the centre of the player's mech at the start. */
    playerStart: PointSchema,
  })
  .superRefine((room, ctx) => {
    const inner = room.wallThickness;
    room.cover.forEach((block, i) => {
      if (block.w < MIN_BLOCK_SIZE || block.h < MIN_BLOCK_SIZE) {
        ctx.addIssue({
          code: 'custom',
          path: ['cover', i],
          message: `cover blocks must be at least ${MIN_BLOCK_SIZE} px on each side`,
        });
      }
      const inside =
        block.x >= inner &&
        block.y >= inner &&
        block.x + block.w <= room.width - inner &&
        block.y + block.h <= room.height - inner;
      if (!inside) {
        ctx.addIssue({
          code: 'custom',
          path: ['cover', i],
          message: 'cover blocks must sit inside the walls',
        });
      }
    });
    if (room.width <= 2 * inner || room.height <= 2 * inner) {
      ctx.addIssue({ code: 'custom', message: 'the walls leave no floor' });
    }
    const start = room.playerStart;
    const onFloor =
      start.x > inner &&
      start.y > inner &&
      start.x < room.width - inner &&
      start.y < room.height - inner;
    const inCover = room.cover.some(
      (b) => start.x >= b.x && start.x <= b.x + b.w && start.y >= b.y && start.y <= b.y + b.h,
    );
    if (!onFloor || inCover) {
      ctx.addIssue({
        code: 'custom',
        path: ['playerStart'],
        message: 'the player must start on the floor, outside the cover',
      });
    }
  });
export type RoomDef = z.infer<typeof RoomDefSchema>;

/**
 * Where a part comes from (design: four tiers). Veil-touched parts arrive in
 * Phase 5, so 'veil' is refused for now, as phantom bullets were in Phase 1.
 */
export const TierSchema = z.enum(['civil', 'military', 'prototype']);

/** What every part has, whatever its slot (the handover's PartDef). */
const partBase = {
  id: z.string().min(1),
  name: z.string().min(1),
  tier: TierSchema,
  /** One plain line on what the part does, for the refit screen. No lore until Phase 5. */
  description: z.string().min(1),
  /** Standing heat: the heat never cools below every fitted part's load added up. */
  heatLoad: z.number().min(0),
};

/** Power a part other than the core draws. The core supplies it: see budget.ts. */
const powerDraw = z.number().min(0);
/** What a part above the legs weighs. The legs carry it. */
const weight = z.number().min(0);

/**
 * A placeholder sound, made in code (gameAudio.ts): a `wave` tone sliding
 * from `hz` to `hz` × `drop`, with some hiss mixed in, fading out over
 * `ms`. The sound groups in soundTuning.ts have the same numbers.
 */
export const SoundDefSchema = z.strictObject({
  wave: z.enum(['sine', 'square', 'sawtooth', 'triangle']),
  volume: z.number().min(0).max(1),
  /** The pitch it starts at. */
  hz: z.number().min(20).max(4000),
  /** How long it takes to fade out. */
  ms: z.number().min(10).max(1000),
  /** The pitch it ends at, as a multiple of where it started. */
  drop: z.number().min(0.05).max(2),
  /** How loud the hiss is, against the tone. */
  noise: z.number().min(0).max(1),
});

export type SoundDef = z.infer<typeof SoundDefSchema>;

/** A core: armour pips, heat capacity and cooling. */
export const CorePartSchema = z.strictObject({
  ...partBase,
  slot: z.literal('core'),
  /** The power every other part draws on. A build may not draw more. */
  powerSupply: z.number().min(0),
  weight,
  /** Hits the mech takes before parts start going offline. */
  pips: z.int().min(1),
  /** The heat at which the arms overheat and lock. */
  heatCapacity: z.number().positive(),
  /** How fast heat falls once it starts cooling, per second. */
  coolRate: z.number().min(0),
  /** The pause after the last shot before heat starts cooling. */
  coolDelayMs: z.number().min(0),
  /** The torso and arms it is drawn as. */
  model: z.strictObject({ frame: z.enum(FRAME_IDS) }),
});

/** Legs: walking speed and the dash. */
export const LegsPartSchema = z.strictObject({
  ...partBase,
  slot: z.literal('legs'),
  powerDraw,
  /** The weight the legs carry at full speed. More slows the walk and the dash. */
  carry: z.number().min(0),
  /** Pixels per second. */
  moveSpeed: z.number().min(0),
  /**
   * Gliding legs speed up and slow down rather than starting and stopping
   * at once, and come out of a dash gliding. Left out, the legs walk.
   */
  glide: z
    .strictObject({
      /** From a standstill to full speed, with a direction held. */
      speedUpMs: z.number().min(0),
      /** From full speed to a standstill, with no direction held. */
      slowDownMs: z.number().min(0),
    })
    .optional(),
  /** The legs they are drawn as, and whether they step or float. */
  model: z.strictObject({ frame: z.enum(FRAME_IDS), gait: z.enum(['walk', 'hover']) }),
  dash: z.strictObject({
    /** How far a dash goes, in pixels. */
    distance: z.number().min(0),
    durationMs: z.number().min(0),
    /** How long the mech cannot be hit, from the start of the dash. */
    invulnMs: z.number().min(0),
    /** From the start of one dash to the earliest start of the next. */
    cooldownMs: z.number().min(0),
  }),
});

/** An arm: a gun firing one pattern. */
export const ArmPartSchema = z.strictObject({
  ...partBase,
  slot: z.literal('arm'),
  powerDraw,
  weight,
  /** The pattern each shot fires, from patterns.json. */
  patternId: z.string().min(1),
  /** Shots a second while the trigger is held. A charged arm's most shots a second. */
  fireRate: z.number().positive(),
  /** Heat each shot adds. A charged arm's shot adds its share of this. */
  heatPerShot: z.number().min(0),
  /** How far ahead of the arm's mount its shots start. */
  barrelLength: z.number().min(0),
  /** What it is drawn as, and whether the hand holds it or the shoulder carries it. */
  model: z.strictObject({ form: z.enum(FORM_IDS), mount: z.enum(['hand', 'shoulder']) }),
  /** What each shot sounds like. */
  sound: SoundDefSchema,
  /**
   * Hold the trigger to charge, let go to fire. A shot's damage and heat
   * grow with the charge. Left out, the arm fires while the trigger is held.
   */
  charge: z
    .strictObject({
      /** How long the trigger must be held for a full charge. */
      fullMs: z.number().positive(),
      /** Letting go sooner than this fires nothing. */
      minMs: z.number().min(0),
      /** Each bullet's damage at full charge. Less charge does its share, at least 1. */
      fullDamage: z.int().min(1),
    })
    .optional(),
});

/**
 * A head: it shows you something. Each names its behaviour, with that
 * behaviour's numbers; the scanner is the only one so far.
 */
export const HeadPartSchema = z.strictObject({
  ...partBase,
  slot: z.literal('head'),
  powerDraw,
  weight,
  /** Shows where each enemy's next pattern will go, before it fires. */
  behaviour: z.literal('scanner'),
  /** How long before an enemy's next pattern starts the scanner shows it. */
  warnMs: z.number().min(0),
  /** The head it is drawn as. */
  model: z.strictObject({ frame: z.enum(FRAME_IDS) }),
});

/**
 * A back part: an ability fired with Q, on a cooldown. Each names its
 * behaviour, with that behaviour's numbers; the pulse is the only one so far.
 */
export const BackPartSchema = z.strictObject({
  ...partBase,
  slot: z.literal('back'),
  powerDraw,
  weight,
  /** Clears the enemy bullets near the mech. */
  behaviour: z.literal('pulse'),
  /** Enemy bullets reaching within this many pixels of the mech's centre are cleared. */
  radius: z.number().min(0),
  /** From one pulse to the earliest next one. */
  cooldownMs: z.number().min(0),
  /** What it is drawn as, on the mech's back. */
  model: z.strictObject({ form: z.enum(FORM_IDS) }),
});

/** Any part. */
export const PartDefSchema = z.discriminatedUnion('slot', [
  CorePartSchema,
  LegsPartSchema,
  ArmPartSchema,
  HeadPartSchema,
  BackPartSchema,
]);
export type PartDef = z.infer<typeof PartDefSchema>;

const slotPart = z.string().min(1);

/**
 * A build: the part in each slot, by id. The core and legs are never empty.
 * src/sim/build.ts lists the slots and the kind of part each takes.
 */
export const BuildDefSchema = z.strictObject({
  id: z.string().min(1),
  slots: z.strictObject({
    core: slotPart,
    legs: slotPart,
    leftArm: slotPart.nullable(),
    rightArm: slotPart.nullable(),
    head: slotPart.nullable(),
    back: slotPart.nullable(),
  }),
});
export type BuildDef = z.infer<typeof BuildDefSchema>;
