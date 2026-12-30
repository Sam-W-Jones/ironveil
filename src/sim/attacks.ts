import type { AttackDef, FireDef, SummonDef } from '../data/schemas';
import { noCrates } from './arena';
import { setMaker, type BulletStore } from './bullets';
import { beginCharge } from './charges';
import { attacksOf, restAfter, type Enemy, type EnemyContext } from './enemy';
import { canSee, isOverCover } from './enemyMoves';
import { MAX_ENEMIES } from './limits';
import { edgeMuzzle } from './edges';
import { laneOf } from './lanes';
import { isChangingPlaces } from './pair';
import { doubleVolley } from './phantoms';
import { isFiring, isVolleyDue, startPattern, stepEmitter, type Muzzle } from './patterns';
import { isClear } from './sight';
import { addNear } from './spawning';
import { finishAttack, patternOf, prepare, timesOf, warn, windupSteps } from './windups';

/**
 * What enemies do to you (plan, Phase 4). An enemy goes through its attacks
 * in order, each followed by its cooldown, passing over any it cannot do now.
 * One with a windup stops and shows a warning first, for the whole of it. The
 * aim follows you until the attack's lock, and holds from there.
 */

export * from './windups';

/**
 * Runs an enemy's attacks for one step, once it has moved and turned. Returns
 * how many volleys it fired.
 */
export function stepAttacks(enemy: Enemy, bullets: BulletStore, context: EnemyContext): number {
  if (enemy.attack === null) {
    enemy.idle += 1;
    const attacks = attacksOf(enemy);
    if (isChangingPlaces(enemy)) return 0;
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
    if (enemy.windup < windupSteps(timesOf(enemy) ?? attack)) {
      warn(enemy, attack, context);
      return 0;
    }
    enemy.windup = null;
    enemy.warning = null;
    launch(enemy, attack, context);
  }
  return attack.kind === 'fire' ? fire(enemy, attack, bullets, context) : 0;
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

/** The windup is over: the attack comes, in this very step. */
function launch(enemy: Enemy, attack: AttackDef, context: EnemyContext): void {
  const { tally, content, sky } = context;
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
      finishAttack(enemy);
      return;
    }
    case 'charge':
      beginCharge(enemy, attack, context);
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
  if (!isFiring(emitter)) finishAttack(enemy);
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
