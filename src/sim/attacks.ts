import type { AttackDef, ChargeDef, FireDef, PatternDef, SummonDef } from '../data/schemas';
import { noCrates } from './arena';
import { setMaker, type BulletStore } from './bullets';
import { smashUnder } from './crates';
import { attacksOf, restAfter, type Enemy, type EnemyContext } from './enemy';
import { canSee, isOverCover, push } from './enemyMoves';
import { MAX_ENEMIES } from './limits';
import { edgeMuzzle } from './edges';
import { doubleVolley } from './phantoms';
import { isFiring, isVolleyDue, startPattern, stepEmitter, type Muzzle } from './patterns';
import { clearRun, isClear } from './sight';
import { addNear } from './spawning';
import { STEPS_PER_SECOND, stepsIn } from './time';

/**
 * What enemies do to you (plan, Phase 4). An enemy goes through its attacks
 * in order, each followed by its cooldown, passing over any it cannot do now.
 * One with a windup stops and shows a warning first, for the whole of it. The
 * aim follows you until the attack's lock, and holds from there.
 */

/** Longer than any room, for a shot with no range. */
const FAR = 4000;

/** A windup in whole steps: the attack comes this many after it begins. */
export const windupSteps = ({ windupMs }: AttackDef): number => Math.ceil(stepsIn(windupMs));

/** Whether its aim holds still in the coming step, so it neither turns nor follows you. */
export function isLocked({ attack, windup }: Enemy): boolean {
  if (!attack || attack.lockMs <= 0) return false;
  return windup === null || windupSteps(attack) - windup - 1 < stepsIn(attack.lockMs);
}

/** Whether it stays where it is in the coming step: it is winding up, or firing something it stands still for. */
export const isRooted = ({ attack, windup }: Enemy): boolean =>
  windup !== null || (attack?.kind === 'fire' && attack.still);

/**
 * Runs an enemy's attacks for one step, once it has moved and turned. Returns
 * how many volleys it fired.
 */
export function stepAttacks(enemy: Enemy, bullets: BulletStore, context: EnemyContext): number {
  if (enemy.attack === null) {
    enemy.idle += 1;
    const attacks = attacksOf(enemy);
    if (enemy.idle < restAfter(enemy, attacks[enemy.last])) return 0;
    const chosen = choose(enemy, attacks, context);
    if (chosen < 0) return 0;
    prepare(enemy, attacks[chosen], context);
    enemy.last = chosen;
    enemy.next = (chosen + 1) % attacks.length;
  } else if (enemy.windup !== null) {
    enemy.windup += 1;
  }
  const attack = enemy.attack as AttackDef | null;
  if (!attack) return 0;
  if (enemy.windup !== null) {
    if (enemy.windup < windupSteps(attack)) {
      warn(enemy, attack, context);
      return 0;
    }
    enemy.windup = null;
    enemy.warning = null;
    launch(enemy, attack, context);
  }
  return attack.kind === 'fire' ? fire(enemy, attack, bullets, context) : 0;
}

/** Drops whatever an enemy was doing, as when a new phase begins. */
export function dropAttack(enemy: Enemy): void {
  enemy.attack = null;
  enemy.windup = null;
  enemy.warning = null;
  enemy.charge = null;
  enemy.stun = 0;
  enemy.emitter.pattern = null;
}

/** Carries a charge one step on, and then the time it stands there. */
export function stepCharge(enemy: Enemy, { arena, crates }: EnemyContext): void {
  const { charge, attack } = enemy;
  if (attack?.kind !== 'charge') return;
  if (!charge) {
    enemy.stun -= 1;
    if (enemy.stun <= 0) finish(enemy);
    return;
  }
  const length = Math.min(charge.left, attack.speed / STEPS_PER_SECOND);
  charge.left -= length;
  // It goes through crates, breaking each it meets, and stops at real cover.
  const blocked = push(enemy, charge.dirX * length, charge.dirY * length, noCrates(arena));
  // A flier goes over them instead.
  if (!enemy.def.flies) smashUnder(crates, enemy, enemy.def.radius);
  if (charge.left > 0 && !blocked) return;
  enemy.charge = null;
  enemy.stun = Math.ceil(stepsIn(attack.stunMs));
  if (enemy.stun === 0) finish(enemy);
}

function finish(enemy: Enemy): void {
  enemy.attack = null;
  enemy.idle = 0;
}

/** The first attack, from the next in its list, that it can do now, or -1. */
function choose(enemy: Enemy, attacks: readonly AttackDef[], context: EnemyContext): number {
  if (isOverCover(enemy, context.arena)) return -1;
  for (let k = 0; k < attacks.length; k++) {
    const i = (enemy.next + k) % attacks.length;
    if (canDo(enemy, attacks[i], context)) return i;
  }
  return -1;
}

function canDo(enemy: Enemy, attack: AttackDef, context: EnemyContext): boolean {
  const { target, arena, enemies } = context;
  const distance = Math.hypot(target.x - enemy.x, target.y - enemy.y);
  if (distance < attack.minRange || distance > (attack.maxRange ?? Infinity)) return false;
  switch (attack.kind) {
    case 'fire':
      return !attack.needsSight || canSee(enemy, context);
    case 'summon':
      if (attack.needsSight && !canSee(enemy, context)) return false;
      return enemies.length < MAX_ENEMIES && countOwn(enemy, attack, enemies) < attack.max;
    case 'charge':
      // Its whole body has to get through, and there must be somewhere to go.
      // It sees through a crate, since it will go through it.
      if (attack.needsSight && !isClear(enemy, target, enemy.def.radius - 0.5, noCrates(arena))) {
        return false;
      }
      return laneOf(enemy, attack, Math.atan2(target.y - enemy.y, target.x - enemy.x), arena) > 0;
  }
}

const countOwn = (enemy: Enemy, { enemyId }: SummonDef, enemies: readonly Enemy[]): number =>
  enemies.reduce((n, { owner, def }) => n + (owner === enemy.id && def.id === enemyId ? 1 : 0), 0);

/** Begins an attack: settles how far off its aim will be, and starts its windup, which may be none. */
function prepare(enemy: Enemy, attack: AttackDef, context: EnemyContext): void {
  const { rng, tally, arena } = context;
  enemy.attack = attack;
  enemy.windup = 0;
  enemy.skew = 0;
  if (attack.kind === 'fire' && attack.spreadDeg > 0) {
    enemy.skew = radians(attack.spreadDeg) * (2 * rng.next() - 1);
  } else if (attack.kind === 'charge' && attack.swerveDeg > 0) {
    const swerve = radians(attack.swerveDeg) * (rng.next() < 0.5 ? -1 : 1);
    // To the other side when that one is walled off.
    const run = laneOf(enemy, attack, enemy.facing + swerve, arena);
    const other = laneOf(enemy, attack, enemy.facing - swerve, arena);
    enemy.skew = run < attack.distance / 2 && other > run ? -swerve : swerve;
  }
  if (windupSteps(attack) === 0) return;
  tally.warnings += 1;
  enemy.warning = { kind: warningOf(attack), angle: enemy.facing, length: 0, width: 0, share: 0 };
}

function warningOf(attack: AttackDef): 'glow' | 'line' | 'lane' | 'stamp' {
  if (attack.kind === 'charge') return 'lane';
  if (attack.kind === 'summon') return 'glow';
  return attack.stamp ? 'stamp' : attack.warning;
}

/** Brings the warning up to date: it shows what would happen if the attack came now. */
function warn(enemy: Enemy, attack: AttackDef, { arena, content }: EnemyContext): void {
  const { warning, def } = enemy;
  if (!warning) return;
  warning.share = (enemy.windup ?? 0) / windupSteps(attack);
  if (attack.kind === 'charge') {
    warning.angle = enemy.facing + enemy.skew;
    warning.length = laneOf(enemy, attack, warning.angle, arena);
    warning.width = 2 * def.radius;
  } else if (attack.kind === 'fire') {
    const pattern = patternOf(attack, content.patterns);
    warning.angle = headingOf(enemy, pattern);
    if (warning.kind === 'line') {
      const { bulletRadius, range = FAR } = pattern;
      const most = range + def.radius;
      warning.length = clearRun(enemy, warning.angle, bulletRadius, most, arena);
      warning.width = 2 * bulletRadius;
    } else if (attack.stamp) {
      warning.length = attack.stamp.radius;
      warning.width = 2 * attack.stamp.radius;
    }
  }
}

/**
 * How far a charge would go: until its body meets a wall or cover, but not
 * a crate, which it breaks. A flier crosses cover, but not walls.
 */
function laneOf(
  enemy: Enemy,
  { distance }: ChargeDef,
  angle: number,
  arena: EnemyContext['arena'],
): number {
  const { flies, radius } = enemy.def;
  return clearRun(
    enemy,
    angle,
    radius,
    distance,
    flies ? { ...arena, cover: [] } : noCrates(arena),
  );
}

/** The windup is over: the attack comes, in this very step. */
function launch(enemy: Enemy, attack: AttackDef, context: EnemyContext): void {
  const { tally, content, sky, arena } = context;
  // The count is of this attack's volleys, and a charge has none.
  enemy.emitter.fired = 0;
  switch (attack.kind) {
    case 'fire':
      startPattern(enemy.emitter, patternOf(attack, content.patterns));
      if (attack.stamp) {
        const { x, y } = enemy;
        const { radius, damage } = attack.stamp;
        // A shell that comes straight down: it lands, and hurts, in the next step.
        const down = { x0: x, y0: y, x1: x, y1: y, age: 0, prevAge: 0, steps: 1 };
        const maker = enemy.def.id;
        sky.shells.push({
          side: 'enemy',
          ...down,
          radius,
          damage,
          pierces: false,
          burst: null,
          maker,
        });
      }
      return;
    case 'summon': {
      const room = attack.max - countOwn(enemy, attack, context.enemies);
      for (let n = Math.min(attack.count, room); n > 0; n--) {
        if (addNear(context.spawner, attack.enemyId, enemy, context)) tally.summons += 1;
      }
      finish(enemy);
      return;
    }
    case 'charge': {
      const angle = enemy.facing + enemy.skew;
      const left = laneOf(enemy, attack, angle, arena);
      enemy.facing = angle;
      enemy.charge = { dirX: Math.cos(angle), dirY: Math.sin(angle), left };
      tally.charges += 1;
    }
  }
}

/** Fires the volleys due, from the enemy's edge or the room's. A flier holds its fire over cover. */
function fire(enemy: Enemy, attack: FireDef, bullets: BulletStore, context: EnemyContext): number {
  const { emitter } = enemy;
  const { arena, rng, sky, phantoms } = context;
  if (isOverCover(enemy, arena)) return 0;
  const pattern = emitter.pattern;
  const muzzle =
    pattern && attack.origin === 'edges' && isVolleyDue(emitter)
      ? edgeMuzzle(pattern, context)
      : muzzleOf(enemy);
  const from = bullets.count;
  setMaker(bullets, enemy.def.id);
  const volleys = stepEmitter(emitter, muzzle, bullets, arena, rng, {
    ...sky,
    maker: enemy.def.id,
  });
  setMaker(bullets, null);
  if (volleys > 0) doubleVolley(bullets, from, muzzle, arena, phantoms);
  if (!isFiring(emitter)) finish(enemy);
  return volleys;
}

function muzzleOf(enemy: Enemy): Muzzle {
  const { x, y, facing, skew, def, emitter, aimX, aimY } = enemy;
  const cos = Math.cos(skew);
  const sin = Math.sin(skew);
  const dx = aimX - x;
  const dy = aimY - y;
  // What never moves is laid under it, not at its edge.
  const reach = emitter.pattern?.speed === 0 && !emitter.pattern.lob ? 0 : def.radius;
  const target = { x: x + dx * cos - dy * sin, y: y + dx * sin + dy * cos };
  return { x, y, facing: facing + skew, reach, target };
}

/** The way the middle of a pattern's first volley would go now. */
export function headingOf(enemy: Enemy, { aim }: PatternDef): number {
  const { x, y, facing, skew, aimX, aimY } = enemy;
  if (aim !== 'player' || (aimX === x && aimY === y)) return facing + skew;
  return Math.atan2(aimY - y, aimX - x) + skew;
}

function patternOf({ patternId }: FireDef, patterns: ReadonlyMap<string, PatternDef>): PatternDef {
  const pattern = patterns.get(patternId);
  // parseContent refuses enemies that use a missing pattern.
  if (!pattern) throw new Error(`no "${patternId}" pattern`);
  return pattern;
}

const radians = (degrees: number): number => (degrees * Math.PI) / 180;
