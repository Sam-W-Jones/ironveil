import type { Tuning } from '../config/tuning';
import type { Content } from '../data/content';
import type { AttackDef, EnemyDef, MoveDef, Point, ThreatRules, TraitDef } from '../data/schemas';
import type { Arena } from './arena';
import type { Crate } from './crates';
import type { Flow } from './flow';
import type { Pair } from './pair';
import { createEmitter, type Emitter } from './patterns';
import type { PhantomSource } from './phantoms';
import type { Rng } from './rng';
import type { Sky } from './shells';
import type { Spawner } from './spawning';
import type { Tally } from './tally';
import { createShove, type Shove } from './shove';
import { NO_THREAT } from './threat';
import { STEPS_PER_SECOND, stepsIn } from './time';

/**
 * One enemy: what it is, and the questions the rest of the game asks about
 * it. What it does in a step is in enemies.ts.
 */

/** What an enemy winding up shows, for the stage to draw. */
export interface EnemyWarning {
  /**
   * - `glow`: something is coming from the enemy itself;
   * - `line`: a shot will go this way;
   * - `lane`: the enemy will;
   * - `stamp`: a circle round it will hurt.
   */
  readonly kind: 'glow' | 'line' | 'lane' | 'stamp';
  /** The way a line or a lane goes, in radians. */
  angle: number;
  /** How long a line or a lane is, from the enemy's centre, or a stamp's radius. In pixels, and 0 for a glow. */
  length: number;
  /** How wide a line or a lane is, or a stamp's circle. 0 for a glow. */
  width: number;
  /** How far through the warning it is, from 0 to just under 1. */
  share: number;
  /** The other lines, when several shots go off at once. */
  more?: readonly { readonly angle: number; readonly length: number }[];
  /** Whether bullets come back from the end of the lane: see ChargeDef's burst. */
  bursts?: boolean;
  /** Where along a lane bullets will be left lying: this far apart, for this much of it. */
  trail?: { readonly everyPx: number; readonly length: number };
}

/** A charge under way. */
export interface Charge {
  readonly dirX: number;
  readonly dirY: number;
  /** How much farther it goes, in pixels. */
  left: number;
  /** How much farther it leaves bullets behind it, and how far it is to the next. */
  trailLeft: number;
  toNext: number;
}

export interface Enemy {
  /** Its own number, never shared with another enemy in the same world: piercing bullets remember it. */
  readonly id: number;
  /** Its type. The debug panel edits defs in place, so edits reach live enemies. */
  readonly def: EnemyDef;
  /** What makes it an elite: one trait, or two late in a run. Empty for a plain one. */
  readonly traits: readonly TraitDef[];
  /** The id of the enemy that called it in, or null. */
  readonly owner: number | null;
  /** The threat rules it was made under: its health, its rests and a boss's phases. */
  readonly threat: ThreatRules;
  x: number;
  y: number;
  /** Where it was at the start of the last step. */
  prevX: number;
  prevY: number;
  /** In radians, like the player's aim. Toward you once it is active, unless its aim is locked or it turns slowly. */
  facing: number;
  /** Steps since it appeared: 0 in the step it does. */
  age: number;
  /** Damage taken. It dies once this reaches its health: see healthOf. */
  harm: number;
  /** Steps since your bullet last hit it: 0 in the step it does. Null before the first. */
  sinceHit: number | null;
  /** How many burning hits it has taken one after another: see burn.ts. */
  burn: number;
  /** The same for your bullets that its plate stopped. */
  sincePlateHit: number | null;
  /** The share of damage it takes now: 1, or less while a Warden shields it. */
  damageShare: number;
  /** Its place in its list of attacks: the one it tries next, and the one it did last. */
  next: number;
  last: number;
  /** Steps since its last attack ended: 0 in the step it did. */
  idle: number;
  /** The attack under way, from the start of its windup to the end of what it does. */
  attack: AttackDef | null;
  /** Steps into the attack's windup: 0 in the step it begins. Null outside one. */
  windup: number | null;
  warning: EnemyWarning | null;
  /** Where it aims: at you, until its aim locks. */
  aimX: number;
  aimY: number;
  /** How far off that this attack goes, in radians. */
  skew: number;
  readonly emitter: Emitter;
  charge: Charge | null;
  /** How many charges of its chain are behind it: 0 in the first, and outside one. */
  chain: number;
  /** How far its charge has to go to get where it is going, for one that crosses to its partner's place. */
  goal: number | null;
  /** What is left of having been thrown: see enemyShove.ts. */
  readonly shove: Shove;
  /** What a wall or cover does to it while it is thrown, or 0, and whether it has just met one: see enemyShove.ts. */
  slam: number;
  slammed: boolean;
  /** Steps a melee hit still holds it for, and how many times the damage it takes until then: see stagger.ts. */
  stagger: number;
  frail: number;
  /** Steps it still has to stand there after a charge. */
  stun: number;
  /** Which of a boss's phases it is in, from 0. */
  phase: number;
  /** Whether its harm has just reached the next phase. */
  phaseDue: boolean;
  /** Steps left of the pause a new phase begins with. */
  pause: number;
  /** Which way round you it goes, or turns: 1 or -1. */
  turn: 1 | -1;
  /** What it shares with its partner, or null for one that has none: see pair.ts. */
  readonly pair: Pair | null;
  /** A wanderer's leg: steps left of it, the way it goes, and whether that is toward you. Or the steps until one turns back. */
  legLeft: number;
  legAngle: number;
  legToYou: boolean;
  /** How many times the damage it takes, as while a weak spot shows: see weakSpot.ts. */
  weakness: number;
  /** Its harm when its next shot began to show, or null while it does not. */
  shownAt: number | null;
  /** Steps it is still frozen for: it neither moves nor fires. */
  frozen: number;
  /** What the next hit adds as it breaks the ice, or 0 for ice that lasts, and whether one has in this step: see frost.ts. */
  brittle: number;
  shattered: boolean;
}

/** What enemies read from the world in a step, and what they may change in it. */
export interface EnemyContext {
  readonly arena: Arena;
  /** The room's crates, which a charge breaks: see crates.ts. */
  readonly crates: readonly Crate[];
  readonly content: Content;
  readonly rng: Rng;
  readonly settings: Tuning['enemies'];
  /** How a throw is taken: see enemyShove.ts. */
  readonly shove: Tuning['shove'];
  /** Where you are, or a decoy in your place: what enemies chase and aim at. */
  readonly target: Point;
  /** Where the shells they lob go. */
  readonly sky: Sky;
  /** The way round cover to you. */
  readonly flow: Flow;
  /** All of them, oldest first. Those called in join the end. */
  readonly enemies: Enemy[];
  readonly spawner: Spawner;
  readonly tally: Tally;
  /** The rules of the run's threat level, which new enemies are made under. */
  readonly threat: ThreatRules;
  /** How many traits an elite brought in now has: the sector's own or the threat's, whichever is more. */
  readonly eliteTraits: number;
  /** What doubles their volleys, or null when nothing does. */
  readonly phantoms: PhantomSource | null;
}

/** What a new enemy may be besides its type. */
export interface EnemyExtras {
  readonly traits?: readonly TraitDef[];
  readonly owner?: number | null;
  /** The threat rules it is made under. None when left out. */
  readonly threat?: ThreatRules;
  readonly pair?: Pair | null;
}

/** Makes enemy `id` at `at`, facing `facing`, at the start of its warmup. */
export function createEnemy(
  id: number,
  def: EnemyDef,
  at: Point,
  facing: number,
  rng: Rng,
  { traits = [], owner = null, threat = NO_THREAT, pair = null }: EnemyExtras = {},
): Enemy {
  const last = def.attacks.length - 1;
  const rest = def.attacks[last].cooldownMs * scaleOf(traits, 'cooldownScale') * threat.restScale;
  return {
    id,
    def,
    traits,
    owner,
    threat,
    x: at.x,
    y: at.y,
    prevX: at.x,
    prevY: at.y,
    facing,
    age: 0,
    harm: 0,
    sinceHit: null,
    burn: 0,
    sincePlateHit: null,
    damageShare: 1,
    next: 0,
    last,
    // Its first attack comes a random part of a cooldown after it warms up,
    // so enemies that appear together do not fire together.
    idle: rng.int(0, Math.floor(stepsIn(rest))),
    attack: null,
    windup: null,
    warning: null,
    aimX: at.x,
    aimY: at.y,
    skew: 0,
    emitter: createEmitter(),
    charge: null,
    chain: 0,
    goal: null,
    shove: createShove(),
    slam: 0,
    slammed: false,
    stagger: 0,
    frail: 1,
    stun: 0,
    phase: 0,
    phaseDue: false,
    pause: 0,
    turn: 1,
    pair,
    legLeft: 0,
    legAngle: 0,
    legToYou: false,
    ...{ weakness: 1, shownAt: null, frozen: 0, brittle: 0, shattered: false },
  };
}

/** How long an enemy takes to appear: a boss longer, so that you see it come. */
export const warmupMsOf = ({ def }: Pick<Enemy, 'def'>, settings: Tuning['enemies']): number =>
  def.rank === 'boss' ? settings.bossWarmupMs : settings.warmupMs;

/** Whether the enemy has warmed up, so it moves, fires, hurts and can be hurt. */
export function isActive(enemy: Enemy, settings: Tuning['enemies']): boolean {
  return enemy.age >= stepsIn(warmupMsOf(enemy, settings));
}

/** Whether it is an elite. */
export const isElite = ({ traits }: Enemy): boolean => traits.length > 0;

/** What an enemy's traits multiply one of its numbers by, all together. */
const scaleOf = (
  traits: readonly TraitDef[],
  key: 'healthScale' | 'speedScale' | 'cooldownScale',
): number => traits.reduce((scale, trait) => scale * trait[key], 1);

/** The damage it takes to kill it, its traits' share included. */
export const healthOf = ({ def, traits, threat }: Enemy): number =>
  def.health * scaleOf(traits, 'healthScale') * threat.healthScale;

/**
 * The share of its health a boss has left when its later phase `index` (from
 * 0) begins. A threat level may replace the shares, as many as it lists.
 */
export const phaseShareOf = (
  { def, threat }: Pick<Enemy, 'def' | 'threat'>,
  index: number,
): number => threat.bossPhases?.[index] ?? def.phases[index].belowHealth;

export function isDead(enemy: Enemy): boolean {
  return enemy.harm >= healthOf(enemy);
}

/** Whether your shots can harm it, and find it: it is whole, still alive, and not between two phases. */
export function isTarget(enemy: Enemy, settings: Tuning['enemies']): boolean {
  return isActive(enemy, settings) && !isDead(enemy) && enemy.pause === 0 && !enemy.phaseDue;
}

/** Whether a Warden shields it now. */
export const isShielded = (enemy: Enemy): boolean => enemy.damageShare < 1;

/** The phase a boss is in, from 1, and how many it has. Any other enemy has one. */
export const phaseOf = ({ phase, def }: Enemy): { phase: number; of: number } => ({
  phase: phase + 1,
  of: def.phases.length + 1,
});

/** What it does in the phase it is in, and the other of a pair in its place. */
function actsOf({ id, phase, def, pair }: Enemy): Pick<EnemyDef, 'move' | 'attacks'> {
  const acts = phase === 0 ? def : def.phases[phase - 1];
  const isNear = !pair || (id === pair.id) === pair.firstNear;
  return isNear ? acts : (acts.pair ?? acts);
}

/** How it moves in the phase it is in. */
export const moveOf = (enemy: Enemy): MoveDef => actsOf(enemy).move;

/** Its attacks in the phase it is in. */
export const attacksOf = (enemy: Enemy): readonly AttackDef[] => actsOf(enemy).attacks;

/** The plate on its front, unless it has none or has shed it. */
export const plateOf = ({ def, phase }: Enemy): EnemyDef['plate'] =>
  def.phases.some(({ shedsPlate }, i) => shedsPlate && phase > i) ? undefined : def.plate;

/** How far it walks in a step. */
export const strideOf = ({ def, traits }: Enemy): number =>
  (def.moveSpeed * scaleOf(traits, 'speedScale')) / STEPS_PER_SECOND;

/** How many steps it waits after an attack before the next. */
export const restAfter = (enemy: Enemy, attack: AttackDef): number =>
  stepsIn(attack.cooldownMs) * scaleOf(enemy.traits, 'cooldownScale') * enemy.threat.restScale;

/** The armour pips you lose when it touches you now: more, for some, during a charge. */
export const contactOf = ({ def, charge, attack }: Enemy): number =>
  charge && attack?.kind === 'charge' ? attack.contactDamage : def.contactDamage;
