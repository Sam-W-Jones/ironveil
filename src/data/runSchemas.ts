import * as z from 'zod';
import { MAX_ENEMIES } from '../sim/limits';
import { PLACE_IDS } from './modelIds';

/**
 * The shapes of a run: the fights its rooms hold (encounters.json) and the
 * sectors it goes down through (sectors.json). runContent.ts checks them
 * against each other and against the enemies and rooms. schemas.ts passes
 * these on, so the rest of the game reads every shape from there.
 */

const id = z.string().min(1);
const ids = z.array(id);

/** The kinds of room that hold a fight. */
export const FightKindSchema = z.enum(['fight', 'elite', 'boss']);
export type FightKind = z.infer<typeof FightKindSchema>;

/**
 * What winning a plain fight pays, rolled for each room as its sector's map
 * grows (plan, Phase 8): a part for an arm, a core or legs, a part for the
 * head or the back, a repair, two parts for a longer fight, or scrap (Phase 12).
 * prizes.ts pays them, and runTuning.ts has the odds.
 */
export const PRIZE_IDS = ['arms', 'frame', 'systems', 'repair', 'cache', 'scrap'] as const;
export type PrizeId = (typeof PRIZE_IDS)[number];

/** How hard a fight is for its sector, from 1. Rooms near the boss get the higher ones. */
const GradeSchema = z.literal([1, 2, 3]);
export type Grade = z.infer<typeof GradeSchema>;

/** An entry's kinds of enemy: the one it names, and any it may be instead. */
export const kindsOf = ({
  enemyId,
  or = [],
}: {
  enemyId: string;
  or?: readonly string[];
}): string[] => [enemyId, ...or];

/** Enemies that appear together. */
export const WaveDefSchema = z
  .strictObject({
    enemies: z
      .array(
        z.strictObject({
          enemyId: id,
          /** Added in Phase 8: types that may come instead, all of them of one type. Which is drawn as the fight begins. */
          or: ids.min(1).optional(),
          /** How many come, or with `upTo`, the fewest. */
          count: z.int().min(1).max(MAX_ENEMIES),
          /** Added in Phase 8: the most that may come. */
          upTo: z.int().min(1).max(MAX_ENEMIES).optional(),
          /** Added in Phase 4: what makes them elites, a trait's id from elites.json, or 'any' for one at random. */
          elite: id.optional(),
        }),
      )
      .min(1),
    /** The next wave comes once this many enemies are left in the room. 0 when left out. */
    nextWhenLeft: z.int().min(0).optional(),
    /** The next wave comes after this long, however many are left. Never by time when left out. */
    nextAfterMs: z.number().positive().optional(),
  })
  .superRefine((wave, ctx) => {
    const total = wave.enemies.reduce((sum, { count }) => sum + count, 0);
    const most = wave.enemies.reduce((sum, { count, upTo }) => sum + (upTo ?? count), 0);
    for (const [i, entry] of wave.enemies.entries()) {
      const { count, upTo } = entry;
      if (new Set(kindsOf(entry)).size < kindsOf(entry).length) {
        ctx.addIssue({
          code: 'custom',
          path: ['enemies', i, 'or'],
          message: 'must not repeat a kind, or the draw would favour it',
        });
      }
      if (upTo === undefined || upTo > count) continue;
      ctx.addIssue({
        code: 'custom',
        path: ['enemies', i, 'upTo'],
        message: 'must be more than count',
      });
    }
    if (most > MAX_ENEMIES) {
      ctx.addIssue({
        code: 'custom',
        path: ['enemies'],
        message: `a wave may bring at most ${MAX_ENEMIES} enemies`,
      });
    }
    if (wave.nextWhenLeft !== undefined && wave.nextWhenLeft >= total) {
      ctx.addIssue({
        code: 'custom',
        path: ['nextWhenLeft'],
        message: 'must be fewer than the wave brings, or the next wave would come at once',
      });
    }
  });
export type WaveDef = z.infer<typeof WaveDefSchema>;

/** One fight: the waves of enemies a room brings in, in order. */
export const EncounterDefSchema = z
  .strictObject({
    id,
    /** The kinds of room it suits. */
    kinds: z.array(FightKindSchema).min(1),
    /** The sectors it suits, by id. */
    sectors: ids.min(1),
    /** Added in Phase 8: how hard a plain fight is for its sector. */
    grade: GradeSchema.default(1),
    waves: z.array(WaveDefSchema).min(1),
  })
  .superRefine(({ waves }, ctx) => {
    const last = waves[waves.length - 1];
    if (last.nextWhenLeft === undefined && last.nextAfterMs === undefined) return;
    ctx.addIssue({
      code: 'custom',
      path: ['waves', waves.length - 1],
      message: 'nothing comes after the last wave, so it has no nextWhenLeft or nextAfterMs',
    });
  });
export type EncounterDef = z.infer<typeof EncounterDefSchema>;

/** One sector: a map of rooms with a boss at the far end. The file lists them in the order you go down. */
const colour = z.string().regex(/^#[0-9a-f]{6}$/, 'must be a colour as #rrggbb');
const share = z.number().min(0).max(2);

/** A sector's light. Each share is of what the debug panel's `stage` and `light` groups give. */
export const SectorLightSchema = z.strictObject({
  /** The main light, which casts the shadows: its strength, its colour, and how high it stands. */
  key: share,
  keyColor: colour,
  heightDeg: z.number().min(20).max(85),
  /** The two lights behind, which edge everything. */
  rim: share,
  /** What metal reflects. */
  reflections: share,
  /** How bright the floor is. */
  floor: share,
  /** The lamp you carry. */
  lamp: share,
});
export type SectorLight = z.infer<typeof SectorLightSchema>;

export const SectorDefSchema = z.strictObject({
  id,
  name: z.string().min(1),
  /** How many ordinary fights its map has. */
  fights: z.int().min(2).max(12),
  /** The room templates it uses but for its bosses', by id. Each serves for the kinds it suits: see rooms.json. */
  rooms: ids.min(1),
  /** Its fights, by the kind of room. */
  encounters: z.strictObject({ fight: ids.min(1), elite: ids }),
  /**
   * The bosses that may stand at its end, each with the room made for it. The
   * seed picks one.
   */
  bosses: z.array(z.strictObject({ encounterId: id, roomId: id })).min(1),
  /** Added in Phase 12: how much scrap a prize of it comes to here. */
  scrap: z.int().min(1).max(40),
  /** Added in Phase 9: what its floor, walls and cover are built of. */
  place: z.enum(PLACE_IDS),
  /** Added in Phase 10: how many traits its elites have at any threat level. 2 makes them late elites. */
  eliteTraits: z.int().min(1).max(2).default(1),
  /** The colour of its floor. Dark, as #rrggbb. */
  floorTint: colour,
  light: SectorLightSchema,
});
export type SectorDef = z.infer<typeof SectorDefSchema>;
