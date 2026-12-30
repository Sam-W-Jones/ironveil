import * as z from 'zod';
import {
  AttacksSchema,
  MoveDefSchema,
  PairDefSchema,
  type AttackDef,
  type ChargeDef,
  type PairDef,
} from './attackSchemas';
import { MACHINE_IDS, SIGN_IDS } from './modelIds';

/**
 * The shapes of enemies: their types (enemies.json) and the traits that make
 * one an elite (elites.json). enemyChecks.ts checks them against each other
 * and against the patterns. schemas.ts passes these on, with the patterns'
 * own shape, so the rest of the game reads every shape from there.
 */

export * from './attackSchemas';
export * from './patternSchemas';

const id = z.string().min(1);
const hex = z.string().regex(/^#[0-9a-f]{6}$/i);

const look = {
  /** Its size, 1 being as drawn. */
  scale: z.number().positive().default(1),
  /** Paints its armour, as #rrggbb. White leaves it graphite. */
  tint: hex.default('#ffffff'),
  /** Added in Phase 7: how polished its armour is, from 0 to 1. */
  gloss: z.number().min(0).max(1).default(0),
  /**
   * Added in Phase 7: a light of its own in place of the orange, in its eyes,
   * on its panels and along its edges: one for each phase, and the last holds
   * for any after it. `strength` is how bright all but the eyes are, and it
   * beats this many times a second. None leaves it lit like every machine.
   */
  lit: z
    .array(
      z.strictObject({
        color: hex,
        strength: z.number().positive().max(2),
        beatHz: z.number().min(0).max(3).default(0),
      }),
    )
    .default([]),
};

/** An enemy type (the handover's EnemyDef). */
export const EnemyDefSchema = z
  .strictObject({
    id,
    name: z.string().min(1),
    /** Added in Phase 5: one plain line on what it does in a fight, for the codex. No lore. */
    description: z.string().min(1),
    /** Added in Phase 3: what it is to a run. A boss drops parts of its own. */
    rank: z.enum(['common', 'boss']).default('common'),
    /** Added in Phase 4: whether the sandbox brings it in. */
    sandbox: z.boolean().default(false),
    health: z.number().positive(),
    radius: z.number().positive(),
    /** Pixels per second. */
    moveSpeed: z.number().min(0),
    /** Added in Phase 4: it passes over cover. It never fires while it is over it. */
    flies: z.boolean().default(false),
    /** Added in Phase 1: armour pips lost when its body touches your cockpit. */
    contactDamage: z.int().min(0).default(1),
    move: MoveDefSchema,
    attacks: AttacksSchema,
    /** Added in Phase 10: there are two of it, with one health, and this is what the other does. */
    pair: PairDefSchema.optional(),
    /**
     * Added in Phase 4: your bullets that meet this arc of its front are
     * stopped, unless they pierce shields. It turns no faster than this. One
     * that turns by itself has no need of a limit.
     */
    plate: z
      .strictObject({
        arcDeg: z.number().positive().max(360),
        turnDegPerSec: z.number().positive().optional(),
      })
      .optional(),
    /**
     * Added in Phase 4: other enemies this close to it, centre to centre,
     * take only this share of the damage. It never shields another like it.
     */
    aura: z
      .strictObject({ radius: z.number().positive(), damageScale: z.number().min(0).max(1) })
      .optional(),
    /**
     * Added in Phase 4: a boss's later phases. Each begins once its health is
     * down to this share, and takes the place of how it moves and attacks.
     */
    phases: z
      .array(
        z.strictObject({
          belowHealth: z.number().gt(0).lt(1),
          move: MoveDefSchema,
          attacks: AttacksSchema,
          /** Needed for a pair, and only for one. */
          pair: PairDefSchema.optional(),
          /** Added in Phase 10: its plate falls off as this phase begins, for good. */
          shedsPlate: z.literal(true).optional(),
        }),
      )
      .default([]),
    /** What it is drawn as: a machine, or a mech wearing a build from builds.json. The hit circle is `radius` alone, whatever the model. */
    model: z.union([
      z.strictObject({ machine: z.enum(MACHINE_IDS), ...look }),
      z.strictObject({ mech: id, ...look }),
    ]),
  })
  .superRefine((def, ctx) => {
    const refuse = (path: (string | number)[], message: string): void =>
      ctx.addIssue({ code: 'custom', path, message });
    def.phases.forEach(({ belowHealth }, i) => {
      if (i > 0 && belowHealth >= def.phases[i - 1].belowHealth) {
        refuse(['phases', i, 'belowHealth'], 'must be lower than the phase before');
      }
    });
    if (def.phases.length > 0 && def.rank !== 'boss') refuse(['phases'], 'only a boss has phases');
    // What makes elites and shields would touch only one of the two.
    if (def.pair && def.rank !== 'boss') refuse(['pair'], 'only a boss is a pair');
    def.phases.forEach(({ pair, shedsPlate }, i) => {
      if (!pair !== !def.pair) refuse(['phases', i, 'pair'], 'a pair is one in every phase');
      if (shedsPlate && !def.plate) refuse(['phases', i, 'shedsPlate'], 'it has no plate');
    });
    const turns = def.move.kind === 'stand' && def.move.turn !== undefined;
    if (def.plate && def.plate.turnDegPerSec === undefined && !turns) {
      refuse(['plate'], 'needs a turnDegPerSec, or nobody could get behind it');
    }
    if (def.move.kind === 'escort' && !def.flies) {
      refuse(['move'], 'an escort must fly: it takes no way round cover');
    }
  });
export type EnemyDef = z.infer<typeof EnemyDefSchema>;

/** Everything an enemy does, in any phase, and either of a pair. */
export const everyAttack = (def: Pick<EnemyDef, 'attacks' | 'pair' | 'phases'>): AttackDef[] =>
  [def, ...def.phases].flatMap(({ attacks, pair }) => [...attacks, ...(pair?.attacks ?? [])]);

/** Every way an enemy runs along a lane: its charges, and a pair's change of places. */
export const everyRun = (
  def: Pick<EnemyDef, 'attacks' | 'pair' | 'phases'>,
): (ChargeDef | NonNullable<PairDef['cross']>)[] => [
  ...everyAttack(def).filter((attack) => attack.kind === 'charge'),
  ...[def, ...def.phases].flatMap(({ pair }) => pair?.cross ?? []),
];

/** A trait that makes any enemy an elite. What it leaves out stays as it was. */
export const TraitDefSchema = z
  .strictObject({
    id,
    name: z.string().min(1),
    /** Multiplies its health... */
    healthScale: z.number().positive().default(1),
    /** ...its walking speed... */
    speedScale: z.number().positive().default(1),
    /** ...and the waits between its attacks. Their warnings stay as long as ever. */
    cooldownScale: z.number().positive().default(1),
    /** The id of a pattern fired where it dies. */
    burst: id.optional(),
    /** Added in Phase 7: what is drawn at its feet, so that you can tell the trait. */
    sign: z.enum(SIGN_IDS),
    /** Added in Phase 10: traits an elite with this one never has as its second, by id. Say why where it is set. */
    notWith: z.array(id).default([]),
  })
  .refine((t) => t.healthScale > 1 || t.speedScale > 1 || t.cooldownScale < 1 || t.burst, {
    message: 'a trait must make an enemy harder in some way',
  });
export type TraitDef = z.infer<typeof TraitDefSchema>;
