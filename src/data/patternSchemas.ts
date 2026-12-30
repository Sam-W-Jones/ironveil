import * as z from 'zod';
import { MAX_PIERCE } from '../sim/limits';

/**
 * The shape of a bullet pattern (patterns.json), whoever fires it. schemas.ts
 * passes it on, so the rest of the game reads every shape from there.
 */

/** A bullet pattern: one emitter firing volleys (the handover's PatternDef). */
export const PatternDefSchema = z
  .strictObject({
    id: z.string().min(1),
    bulletsPerVolley: z.int().min(1),
    /** Total arc in degrees; 360 is a full ring. */
    spreadDeg: z.number().min(0).max(360),
    /** Pixels per second. 0 only for a bullet with a life, such as a mine. A lobbed shell ignores it. */
    speed: z.number().min(0),
    /** Rotates the emitter between volleys. */
    spinDegPerSec: z.number().default(0),
    /** Added in Phase 4: every other volley turns the other way, so two spirals cross. */
    mirror: z.boolean().default(false),
    /**
     * Added in Phase 4: the bullets of a volley fly side by side in a row
     * this wide, all the same way, in place of a spread. Each volley leaves a
     * gap in the row, this wide, somewhere at random.
     */
    wall: z.strictObject({ width: z.number().positive(), gap: z.number().min(0) }).optional(),
    volleys: z.int().min(1),
    volleyIntervalMs: z.number().min(0),
    aim: z.enum(['player', 'fixed', 'random']),
    bulletRadius: z.number().positive(),
    /** Added in Phase 1: armour pips or health removed per hit. */
    damage: z.int().min(1).default(1),
    /** Always 'normal': phantoms come from the exposure of your build, never from a pattern. */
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
    /**
     * Added in Phase 4: how fast each bullet turns toward its nearest target,
     * in degrees a second. Yours follow the nearest enemy, and theirs you.
     */
    homing: z.number().min(0).default(0),
    /** Added in Phase 4: each bullet vanishes after this long. No limit when left out. */
    lifeMs: z.number().positive().optional(),
    /**
     * Added in Phase 4: the id of a pattern fired where each bullet ends by
     * its life or range, or where a lobbed shell lands.
     */
    burst: z.string().min(1).optional(),
    /** Added in Phase 4: it bursts on what it hits, too: a wall, cover or a target. */
    burstOnHit: z.boolean().default(false),
    /** Added in Phase 4: a Bulwark's plate and a Warden's shield do nothing against it. */
    piercesShields: z.boolean().default(false),
    /**
     * Added in Phase 5: each bullet passes through cover and walls. It is
     * gone by its range or life, or once it is out of the room.
     */
    hollow: z.boolean().default(false),
    /**
     * Added in Phase 4: each bullet is a shell that flies over everything and
     * lands where the shooter aimed, no farther off than `range`. It hurts
     * the other side in a circle where it lands, or bursts there, or both.
     */
    lob: z
      .strictObject({
        flightMs: z.number().positive(),
        /** The size of that circle, which is marked on the floor while the shell flies. */
        landRadius: z.number().positive(),
        /** 0 hurts nothing: the burst does the work. */
        landDamage: z.int().min(0).default(0),
      })
      .optional(),
  })
  .refine((p) => p.bulletsPerVolley === 1 || p.spreadDeg > 0 || p.wall !== undefined, {
    message: 'several bullets per volley need a spread above 0 or a wall, or they would overlap',
  })
  .refine((p) => !p.wall || (p.spreadDeg === 0 && p.lob === undefined), {
    message: 'a wall takes the place of a spread, and shells never fly in one',
  })
  .refine((p) => !p.wall || p.wall.gap < p.wall.width, {
    message: "a wall's gap must be narrower than the wall",
  })
  .refine((p) => p.volleys === 1 || p.volleyIntervalMs > 0, {
    message: 'several volleys need an interval above 0, or they would overlap',
  })
  .refine((p) => p.speed > 0 || p.lifeMs !== undefined || p.lob !== undefined, {
    message: 'a bullet that never moves needs a lifeMs, or it would lie there for ever',
  })
  .refine((p) => !p.burstOnHit || p.burst !== undefined, {
    message: 'burstOnHit needs a burst',
  })
  .refine((p) => !p.lob || p.range !== undefined, {
    message: 'a lobbed shell needs a range',
  })
  .refine((p) => !p.lob || p.lob.landDamage > 0 || p.burst !== undefined, {
    message: 'a lobbed shell needs a landDamage or a burst, or it would do nothing',
  })
  .refine((p) => !p.lob || (p.homing === 0 && p.lifeMs === undefined && p.pierce === 0), {
    message: 'a lobbed shell hits nothing on its way, so it has no homing, lifeMs or pierce',
  });
export type PatternDef = z.infer<typeof PatternDefSchema>;
