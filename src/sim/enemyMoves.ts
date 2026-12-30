import type { MoveDef, Point } from '../data/schemas';
import type { Arena } from './arena';
import { bodyFits, moveBody, settleBody } from './body';
import { keepCircleInRect } from './collision';
import { isTarget, moveOf, strideOf, type Enemy, type EnemyContext } from './enemy';
import { wayTo } from './flow';
import { clearRun, isClear } from './sight';
import { stepsIn } from './time';

/**
 * How enemies move (plan, Phase 4): one mover for each kind in the data, and
 * what they share. A walker slides along cover and finds its way round it. A
 * flier goes straight over, but never comes to rest there, where no shot of
 * yours could reach it.
 */

type Move<K extends MoveDef['kind']> = Extract<MoveDef, { kind: K }>;

/** An eighth of a turn. */
const EIGHTH = Math.PI / 4;
/** One that got less than this share of the way it meant to has something in front of it. */
const BLOCKED_SHARE = 0.5;
/** How far a retreat looks for open floor, and how many ways a wanderer looks before a leg. */
const RETREAT_LOOK = 48;
const LEG_TRIES = 6;
const LEG_LOOK = 240;

/** Moves an enemy by its own feet, or not at all, for one step. */
export function moveEnemy(enemy: Enemy, context: EnemyContext): void {
  const { x, y } = enemy;
  walk(enemy, moveOf(enemy), context);
  if (enemy.def.flies && enemy.x === x && enemy.y === y) leaveCover(enemy, context.arena);
}

function walk(enemy: Enemy, move: MoveDef, context: EnemyContext): void {
  switch (move.kind) {
    case 'chase':
      return chase(enemy, move, context);
    case 'orbit':
      return orbit(enemy, move, context);
    case 'charge':
      return lineUp(enemy, move, context);
    case 'stand':
      return;
    case 'keepAway':
      return keepAway(enemy, move, context);
    case 'wander':
      return wander(enemy, move, context);
    case 'escort':
      return escort(enemy, move, context);
  }
}

/** Moves it by (dx, dy), as a walker or a flier. Returns whether something stopped it. */
export function push(enemy: Enemy, dx: number, dy: number, arena: Arena): boolean {
  const { x, y, def } = enemy;
  if (def.flies) {
    enemy.x += dx;
    enemy.y += dy;
    keepCircleInRect(enemy, def.radius, arena.floor);
  } else {
    moveBody(enemy, dx, dy, def.radius, arena);
  }
  const wanted = Math.hypot(dx, dy);
  return wanted > 0 && Math.hypot(enemy.x - x, enemy.y - y) < wanted * BLOCKED_SHARE;
}

/** Whether a flier is over cover, where it neither fires nor can be hit. */
export const isOverCover = (enemy: Enemy, arena: Arena): boolean =>
  enemy.def.flies && !bodyFits(enemy, enemy.def.radius, arena);

/** Whether an enemy can see you: a shot could reach you past the cover. */
export const canSee = (enemy: Enemy, { target, settings, arena }: EnemyContext): boolean =>
  isClear(enemy, target, settings.sightRadius, arena);

const distanceTo = (enemy: Enemy, to: Point): number => Math.hypot(to.x - enemy.x, to.y - enemy.y);

/** Goes straight toward a point, no farther than it or than `stride`. Returns whether something stopped it. */
function goTo(enemy: Enemy, to: Point, stride: number, arena: Arena): boolean {
  const dx = to.x - enemy.x;
  const dy = to.y - enemy.y;
  const distance = Math.hypot(dx, dy);
  if (distance === 0) return false;
  const share = Math.min(distance, stride) / distance;
  return push(enemy, dx * share, dy * share, arena);
}

function goAt(enemy: Enemy, angle: number, stride: number, arena: Arena): boolean {
  return push(enemy, Math.cos(angle) * stride, Math.sin(angle) * stride, arena);
}

/** Comes nearer to you: straight, or for a walker with cover in the way, round it. */
function approach(enemy: Enemy, stride: number, { target, flow, arena }: EnemyContext): void {
  const { def } = enemy;
  goTo(enemy, def.flies ? target : wayTo(flow, enemy, target, def.radius, arena), stride, arena);
}

/**
 * Backs away from you: straight, or by the first open way to either side of
 * that. In a corner it stands its ground, since any way out leads past you.
 */
function retreat(enemy: Enemy, stride: number, { target, arena }: EnemyContext): void {
  const away = Math.atan2(enemy.y - target.y, enemy.x - target.x);
  const { flies, radius } = enemy.def;
  const { floor } = arena;
  // Toward the middle of the floor first, so it runs along a wall and not into the corner.
  const inward =
    Math.atan2(floor.y + floor.h / 2 - enemy.y, floor.x + floor.w / 2 - enemy.x) - away;
  const side = Math.sin(inward) >= 0 ? EIGHTH : -EIGHTH;
  for (const turn of [0, side, -side, 2 * side, -2 * side]) {
    const room = clearRun(enemy, away + turn, radius, RETREAT_LOOK, arena);
    if (room < RETREAT_LOOK && !(flies && isOverCover(enemy, arena))) continue;
    goAt(enemy, away + turn, stride, arena);
    return;
  }
}

function chase(enemy: Enemy, { range }: Move<'chase'>, context: EnemyContext): void {
  const gap = distanceTo(enemy, context.target) - range;
  const stride = strideOf(enemy);
  // Never past its range in one step, unless it has to come closer to see you.
  if (!canSee(enemy, context)) approach(enemy, stride, context);
  else if (gap > 0) approach(enemy, Math.min(gap, stride), context);
}

function orbit(enemy: Enemy, move: Move<'orbit'>, context: EnemyContext): void {
  const { target, settings, arena } = context;
  // By age, so those that came together turn together.
  const back = Math.floor(enemy.age / Math.max(1, stepsIn(move.reverseMs))) % 2 === 1;
  const way = (back ? -1 : 1) * enemy.turn;
  const distance = distanceTo(enemy, target);
  const off = (distance - move.range) / Math.max(1, settings.orbitBand);
  const inward = Math.min(1, Math.max(-1, off));
  const across = Math.sqrt(1 - inward * inward) * way;
  const angle = Math.atan2(target.y - enemy.y, target.x - enemy.x) + Math.atan2(across, inward);
  if (goAt(enemy, angle, strideOf(enemy), arena)) enemy.turn = enemy.turn === 1 ? -1 : 1;
}

function lineUp(enemy: Enemy, { near, far }: Move<'charge'>, context: EnemyContext): void {
  const { target, arena } = context;
  const distance = distanceTo(enemy, target);
  const stride = strideOf(enemy);
  // The run must be clear for its whole body, not only for its eyes.
  const open = isClear(enemy, target, enemy.def.radius - 0.5, arena);
  if (!open || distance > far) approach(enemy, stride, context);
  else if (distance < near) retreat(enemy, stride, context);
}

function keepAway(
  enemy: Enemy,
  move: Pick<Move<'keepAway'>, 'near' | 'far' | 'strafe' | 'seeksSight'>,
  context: EnemyContext,
): void {
  const { target, arena } = context;
  const distance = distanceTo(enemy, target);
  const stride = strideOf(enemy);
  // With no line to you it goes on round by its flow, even inside `near`: backing off
  // from cover between you would hold it there, blind, for as long as you stay put.
  if (move.seeksSight && !canSee(enemy, context)) return approach(enemy, stride, context);
  if (distance < move.near) return retreat(enemy, stride, context);
  if (distance > move.far) return approach(enemy, stride, context);
  if (move.strafe === 0) return;
  const side = Math.atan2(target.y - enemy.y, target.x - enemy.x) + (enemy.turn * Math.PI) / 2;
  if (goAt(enemy, side, stride * move.strafe, arena)) enemy.turn = enemy.turn === 1 ? -1 : 1;
}

function wander(enemy: Enemy, move: Move<'wander'>, context: EnemyContext): void {
  const { rng, arena, target } = context;
  if (enemy.legLeft <= 0) {
    enemy.legLeft = Math.max(1, Math.round(stepsIn(move.legMs)));
    enemy.legToYou = rng.next() < move.pull;
    // Of a few ways, the one with the most open floor, so it seldom walks into things.
    let longest = -1;
    for (let k = 0; k < LEG_TRIES; k++) {
      const angle = rng.next() * 2 * Math.PI;
      const run = clearRun(enemy, angle, enemy.def.radius, LEG_LOOK, arena);
      if (run <= longest) continue;
      longest = run;
      enemy.legAngle = angle;
    }
  }
  enemy.legLeft -= 1;
  const stride = strideOf(enemy);
  if (enemy.legToYou) {
    if (distanceTo(enemy, target) > move.near) approach(enemy, stride, context);
    else enemy.legLeft = 0;
  } else if (goAt(enemy, enemy.legAngle, stride, arena)) {
    enemy.legLeft = 0;
  }
}

function escort(enemy: Enemy, move: Move<'escort'>, context: EnemyContext): void {
  const { enemies, settings, target, arena } = context;
  let ward: Enemy | null = null;
  let nearest = Infinity;
  for (const other of enemies) {
    if (other.def.aura || !isTarget(other, settings)) continue;
    const distance = distanceTo(enemy, other);
    if (distance >= nearest) continue;
    nearest = distance;
    ward = other;
  }
  if (!ward) {
    keepAway(enemy, { near: move.near, far: move.far, strafe: 0, seeksSight: true }, context);
    return;
  }
  const away = Math.atan2(ward.y - target.y, ward.x - target.x);
  const gap = move.gap + ward.def.radius + enemy.def.radius;
  const post = { x: ward.x + Math.cos(away) * gap, y: ward.y + Math.sin(away) * gap };
  // Beside cover rather than over it, and on the floor.
  settleBody(post, enemy.def.radius, arena);
  goTo(enemy, post, strideOf(enemy), arena);
}

/** Takes a flier that has stopped over cover off it, toward the nearest open floor. */
function leaveCover(enemy: Enemy, arena: Arena): void {
  if (!isOverCover(enemy, arena)) return;
  const out = { x: enemy.x, y: enemy.y };
  settleBody(out, enemy.def.radius, arena);
  goTo(enemy, out, strideOf(enemy), arena);
}
