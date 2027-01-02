import * as z from 'zod';
import { pairedBall, pairedMaul, pairedPile } from './pairSchemas';

/**
 * What the melee arms of Phase 12 do, each a use an arm may have in place of a
 * pattern: fields of an arm in armSchemas.ts. The Arc blade's is `sweep`, which
 * is there too. All of them give guard and stagger what they hit: see
 * src/sim/guard.ts and stagger.ts. An offline one keeps a weak form of itself.
 */
export const meleeUses = {
  /**
   * A weight on a chain. While the trigger is held it swings round you, `fireRate`
   * turns a second at its fastest, and each turn adds the arm's heat. Each time it
   * comes round at its widest it flies to where you aim, and is hauled back into
   * the swing. Let go, and it comes in.
   */
  ball: z
    .strictObject({
      /** How far from the mech's centre it swings, as it begins and at its widest. */
      near: z.number().positive(),
      far: z.number().positive(),
      /** How long it takes to be at its widest, fastest and hardest. */
      upMs: z.number().positive(),
      /** The size of the weight. */
      radius: z.number().positive(),
      /** What a swing does to each enemy it meets, once a turn: as it begins, and at its hardest. */
      damage: z.int().min(1),
      fullDamage: z.int().min(1),
      /** What it does to each it flies through when thrown at its hardest, on the way out and again on the way back. */
      thrownDamage: z.int().min(1),
      throwRange: z.number().positive(),
      /** In pixels a second. */
      throwSpeed: z.number().positive(),
      /** How many there are, spread evenly round you. */
      weights: z.int().min(1).max(2).default(1),
      /** Crates it meets break. */
      breaks: z.boolean().default(false),
      /** Thrown, it bursts on the first thing it meets. */
      burst: z.strictObject({ radius: z.number().positive(), damage: z.int().min(1) }).optional(),
      ...pairedBall,
    })
    .refine(({ near, far }) => near <= far, { path: ['far'], message: 'is no less than near' })
    .optional(),
  /**
   * Teeth that bite `fireRate` times a second for as long as the trigger holds
   * them against something. They bite harder the longer they are in it, and it
   * drags you along.
   */
  saw: z
    .strictObject({
      /** How far from the mech's centre it bites, to the enemy's edge. */
      reach: z.number().positive(),
      arcDeg: z.number().positive().max(360),
      /** What a bite does at first... */
      damage: z.number().positive(),
      /** ...and how many times as much once it has been in for `upMs`. */
      times: z.number().min(1),
      upMs: z.number().positive(),
      /** A kill leaves it biting at its hardest for this long, to find the next enemy in. */
      keepMs: z.number().positive().optional(),
      /** While it bites, enemy bullets this near in front go back as yours. */
      wards: z
        .strictObject({ radius: z.number().positive(), arcDeg: z.number().positive().max(360) })
        .optional(),
    })
    .optional(),
  /**
   * One heavy blow on the nearest enemy straight in front, in the step it is
   * asked for. It throws what it hits, and something solid behind that hurts it
   * again. Then it is drawn back until the next, `fireRate` times a second.
   */
  pile: z
    .strictObject({
      /** How far from the mech's centre it reaches, to the enemy's edge, and how wide it is. */
      reach: z.number().positive(),
      width: z.number().positive(),
      damage: z.int().min(1),
      /** How far a blow throws what it hits. A boss, and what never leaves its place, stays. */
      throws: z.number().min(0),
      /** What a wall or cover behind it does to it. */
      slamDamage: z.int().min(0),
      /** It goes on through everything in its line. */
      through: z.boolean().default(false),
      /** Each hit you take adds this share of a blow to the next that lands... */
      perHit: z.number().positive().optional(),
      /** ...up to this much more. */
      mostExtra: z.number().positive().default(1),
      ...pairedPile,
    })
    .optional(),
  /**
   * A hook on a line. It pulls the first small enemy it meets to you, and you to
   * a large one, a wall or cover, and strikes what it has brought together.
   */
  hook: z
    .strictObject({
      range: z.number().positive(),
      /** How fast the hook flies, and how fast it pulls, in pixels a second. */
      speed: z.number().positive(),
      pull: z.number().positive(),
      /** The size of the hook. */
      radius: z.number().positive(),
      damage: z.int().min(1),
      /** Where a pull ends, you fly on this far the way you steer. */
      sling: z.number().positive().optional(),
      /** What it caught stays in front of you while you hold the trigger, for so long at most, and stops bullets. */
      tether: z
        .strictObject({
          ms: z.number().positive(),
          /** How far from you it hangs, edge to edge. */
          gap: z.number().min(0),
          /** How far it is thrown when you let it go. */
          throws: z.number().min(0),
        })
        .optional(),
    })
    .optional(),
  /** A blow that comes down where you aim, close by: a ring that hurts, clears bullets and staggers. */
  maul: z
    .strictObject({
      /** How far from the mech's centre it comes down at most. */
      range: z.number().positive(),
      /** From the trigger to the blow. */
      fallMs: z.number().min(0),
      radius: z.number().positive(),
      damage: z.int().min(1),
      /** How far it throws what it hits. */
      shove: z.number().min(0),
      /** A second ring that follows from the same place. */
      again: z
        .strictObject({
          afterMs: z.number().positive(),
          radius: z.number().positive(),
          damage: z.int().min(1),
        })
        .optional(),
      /** What it staggers takes this many times the damage from everything, until it stands again. */
      frail: z.number().min(1).optional(),
      /** It staggers for this many times as long as the other arms. */
      staggers: z.number().positive().default(1),
      ...pairedMaul,
    })
    .optional(),
};

/** The names of those uses. */
export const MELEE_USES = ['ball', 'saw', 'pile', 'hook', 'maul'] as const;
export type MeleeUse = (typeof MELEE_USES)[number];

type UseDef<K extends MeleeUse> = Readonly<NonNullable<z.infer<(typeof meleeUses)[K]>>>;
export type BallDef = UseDef<'ball'>;
export type SawDef = UseDef<'saw'>;
export type PileDef = UseDef<'pile'>;
export type HookDef = UseDef<'hook'>;
export type MaulDef = UseDef<'maul'>;

/** The use a melee arm of Phase 12 has. */
export interface MeleeDefs {
  readonly ball?: BallDef;
  readonly saw?: SawDef;
  readonly pile?: PileDef;
  readonly hook?: HookDef;
  readonly maul?: MaulDef;
}
