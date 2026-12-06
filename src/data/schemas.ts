import * as z from 'zod';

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
  /** Fired in order, each followed by its cooldown. */
  patterns: z
    .array(z.strictObject({ patternId: z.string().min(1), cooldownMs: z.number().min(0) }))
    .min(1),
});
export type EnemyDef = z.infer<typeof EnemyDefSchema>;

/**
 * The smallest blocks allowed, in pixels. A fast bullet moves about 12 px per
 * step, so a thinner block could be skipped over between two steps.
 */
export const MIN_BLOCK_SIZE = 16;

/**
 * One room: its size, the thickness of the walls around its edge and the
 * cover blocks inside. The handover leaves room data to Phase 3, so this is a
 * small shape of our own that Phase 3's room templates may replace.
 */
export const RoomDefSchema = z
  .strictObject({
    id: z.string().min(1),
    width: z.number().positive(),
    height: z.number().positive(),
    wallThickness: z.number().min(MIN_BLOCK_SIZE),
    cover: z.array(RectSchema),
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
  });
export type RoomDef = z.infer<typeof RoomDefSchema>;
