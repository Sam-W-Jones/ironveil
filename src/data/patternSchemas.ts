import * as z from 'zod';
import { MAX_BOUNCES, MAX_PIERCE } from '../sim/limits';

/**
 * The shape of a bullet pattern (patterns.json), whoever fires it. schemas.ts
 * passes it on, so the rest of the game reads every shape from there.
 */

/** Whether a pattern's bullets do anything that only a bullet on its way can. */
const usesFlight = (p: {
  bounces: number;
  returns: boolean;
  hangMs?: number;
  endsAtAim: boolean;
  eats: number;
  begins?: object;
  wanderMs?: number;
  burns: number;
}): boolean =>
  p.bounces > 0 ||
  p.returns ||
  p.hangMs !== undefined ||
  p.endsAtAim ||
  p.eats > 0 ||
  p.begins !== undefined ||
  p.wanderMs !== undefined ||
  p.burns > 0;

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
    /** Added in Phase 4: it bursts on the first thing it strikes, too: a wall, cover or a target. One that pierces flies on. */
    burstOnHit: z.boolean().default(false),
    /** Added in Phase 4: a Bulwark's plate and a Warden's shield do nothing against it. */
    piercesShields: z.boolean().default(false),
    /**
     * Added in Phase 5: each bullet passes through cover and walls. It is
     * gone by its range or life, or once it is out of the room.
     */
    hollow: z.boolean().default(false),
    /** Added in Phase 12: how many times each bullet springs off the walls and cover it meets. */
    bounces: z.int().min(0).max(MAX_BOUNCES).default(0),
    /** Added in Phase 12: each turns round once, where its range ends or something solid stops it, and flies the same way back. */
    returns: z.boolean().default(false),
    /** Added in Phase 12: each slows to rest in this long, and waits there until its `lifeMs` is over. */
    hangMs: z.number().min(0).optional(),
    /** Added in Phase 12: each flies no farther than where the shooter aims, and so ends, bursts or turns back there. */
    endsAtAim: z.boolean().default(false),
    /** Added in Phase 12: how many enemy bullets each of yours takes out on its way. Enemy bullets ignore it. */
    eats: z.int().min(0).default(0),
    /**
     * Added in Phase 12: each drifts along a curve, to one side or the other
     * by chance, for this long before its homing takes hold. `curlDeg` is how
     * fast it turns while it does, in degrees a second.
     */
    wanderMs: z.number().positive().optional(),
    curlDeg: z.number().positive().optional(),
    /**
     * Added in Phase 12: each of your bullets that hits an enemy which was hit
     * again and again by yours in the last moment does this much more, for each
     * hit before it, up to `burn.most` in partTuning.ts.
     */
    burns: z.number().min(0).default(0),
    /**
     * Added in Phase 12: where each bullet starts in place of the barrel. At
     * the `wall` it would have reached, and it flies back to where it was
     * fired from. Or on a `ring` this far round the shooter, a volley spread
     * evenly along it, and each heads for the aim.
     */
    begins: z
      .discriminatedUnion('at', [
        z.strictObject({ at: z.literal('wall') }),
        z.strictObject({ at: z.literal('ring'), radius: z.number().positive() }),
      ])
      .optional(),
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
        /**
         * Added in Phase 12: each lands this far from where it was fired,
         * whatever the shooter aims at. It is how a burst throws shells.
         */
        reach: z.number().positive().optional(),
      })
      .optional(),
    /**
     * It is no bullet but a beam, there at once from the barrel to the first
     * wall or cover, `bulletRadius` to each side. It hurts each enemy it meets
     * once, and with a `burst` it ends and bursts at the first thing it meets.
     * Only yours: the speed means nothing to it.
     */
    ray: z
      .strictObject({
        /** How long it stands, and how long its trace takes to go after that. */
        ms: z.number().positive(),
        fadeMs: z.number().min(0),
        /** The share of its damage it does to everything behind the first thing it strikes. */
        behind: z.number().positive().max(1).default(1),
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
  })
  .refine((p) => p.hangMs === undefined || p.lifeMs !== undefined, {
    message: 'a bullet with a hangMs needs a lifeMs, or it would lie there for ever',
  })
  .refine((p) => p.bounces === 0 || !p.hollow, {
    message: 'a hollow bullet goes through what others bounce off',
  })
  .refine((p) => (p.wanderMs === undefined) === (p.curlDeg === undefined), {
    message: 'wanderMs and curlDeg go together',
  })
  .refine((p) => p.wanderMs === undefined || p.homing > 0, {
    message: 'a bullet wanders before it homes, so it needs a homing',
  })
  .refine(
    (p) => !p.ray || (!p.lob && !usesFlight(p) && p.homing === 0 && p.pierce === 0 && !p.hollow),
    {
      message:
        'a beam is there at once, so nothing a bullet does on its way is for it, nor a pierce',
    },
  )
  .refine((p) => !p.ray || p.burstOnHit === (p.burst !== undefined), {
    message: 'a beam with a burst bursts on what it meets, so it needs a burstOnHit',
  })
  .refine((p) => p.wall === undefined || p.begins === undefined, {
    message: 'the bullets of a wall start side by side, so it has no begins',
  })
  .refine((p) => !p.lob || !usesFlight(p), {
    message:
      'a lobbed shell flies over everything to where it lands, so it has no bounces, returns, hangMs, endsAtAim, eats, wander, burns or begins',
  });

export type PatternDef = z.infer<typeof PatternDefSchema>;
