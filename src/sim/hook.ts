import type { HookDef } from '../data/meleeSchemas';
import type { MechStats } from './build';
import { isTarget, type Enemy } from './enemy';
import { push } from './enemyMoves';
import { isAnchored, throwEnemy } from './enemyShove';
import { greet } from './greet';
import { besideIt, enemyBy, isHauled, startHaul } from './haul';
import { moversMeet } from './hits';
import { meleeHit } from './meleeHit';
import { hurtId } from './pair';
import { addShove } from './shove';
import { clearRun } from './sight';
import type { GearSlot } from './slots';
import { isSmall, stagger } from './stagger';
import { stopWith } from './tether';
import { STEPS_PER_SECOND, stepsIn } from './time';
import type { GunSettings } from './weapon';
import type { World } from './world';

/**
 * A hook on a line (plan, Phase 12: the Grapple). It flies where you point. The
 * first small enemy it meets it pulls to you; a large one, a wall or cover it
 * pulls you to: see haul.ts. What it has brought together it strikes. An enemy
 * on the line moves as any other does, so it too can end in no wall.
 */
export interface Hook {
  /**
   * - `out`: it flies;
   * - `reel`: a small enemy comes to you;
   * - `haul`: you go to what it is in;
   * - `hold`: a small enemy hangs in front of you: see tether.ts;
   * - `back`: it comes home with nothing.
   *
   * Null while it is on the arm.
   */
  phase: 'out' | 'reel' | 'haul' | 'hold' | 'back' | null;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  angle: number;
  /** How much farther it can fly, in pixels. */
  range: number;
  /** The enemy on it, by its number. */
  target: number | null;
  /** Steps in this phase. */
  age: number;
}

export const createHook = (): Hook => ({
  ...{ phase: null, x: 0, y: 0, prevX: 0, prevY: 0, angle: 0 },
  ...{ range: 0, target: null, age: 0 },
});

export function dropHook(hook: Hook): void {
  hook.phase = null;
  hook.target = null;
}

/** An enemy whose body has got no nearer than this in a step is stuck behind something, in pixels. */
const STUCK = 0.5;

/** Throws the hook out along `angle`. */
export function startHook({ player }: World, hook: Hook, def: HookDef, angle: number): void {
  const { x, y } = player;
  Object.assign(hook, { phase: 'out', x, y, prevX: x, prevY: y, angle });
  Object.assign(hook, { range: def.range, target: null, age: 0 });
}

const enter = (hook: Hook, phase: Hook['phase'], target: number | null = hook.target): void => {
  hook.phase = phase;
  hook.target = target;
  hook.age = 0;
};

/** Runs the hook on one arm for one step. */
export function stepHook(
  world: World,
  slot: GearSlot,
  arm: GunSettings,
  def: HookDef,
  stats: MechStats,
): void {
  const { hook, up } = world.player.weapon.guns[slot];
  hook.prevX = hook.x;
  hook.prevY = hook.y;
  hook.age += 1;
  if (hook.phase === 'out') fly(world, hook, def);
  else if (hook.phase === 'reel') reel(world, hook, arm, def, up, stats);
  else if (hook.phase === 'haul') follow(world, hook, arm, def, stats);
  else if (hook.phase === 'hold') hold(world, hook, def, up, stats);
  else if (hook.phase === 'back') goHome(world, hook, def);
}

function fly(world: World, hook: Hook, def: HookDef): void {
  const { player, enemies, arena, tuning, tally } = world;
  const stride = Math.min(hook.range, def.speed / STEPS_PER_SECOND);
  const run = clearRun(hook, hook.angle, def.radius, stride, arena);
  hook.x += Math.cos(hook.angle) * run;
  hook.y += Math.sin(hook.angle) * run;
  hook.range -= run;
  let met: Enemy | null = null;
  let best = Infinity;
  for (const enemy of enemies) {
    if (!isTarget(enemy, tuning.enemies)) continue;
    if (!moversMeet(hook, enemy, def.radius + enemy.def.radius)) continue;
    const far = Math.hypot(enemy.x - player.x, enemy.y - player.y) - enemy.def.radius;
    if (far >= best) continue;
    met = enemy;
    best = far;
  }
  if (met) {
    tally.hookBites += 1;
    const pulls = isSmall(met) && !isAnchored(met);
    enter(hook, pulls ? 'reel' : 'haul', hurtId(met));
    if (!pulls) haulTo(world, hook, def, met);
    else stagger(met, tuning.stagger.ms);
    return;
  }
  if (run < stride) {
    tally.hookBites += 1;
    enter(hook, 'haul', null);
    haulTo(world, hook, def, null);
    return;
  }
  if (hook.range <= 0) enter(hook, 'back');
}

function haulTo(world: World, hook: Hook, { pull }: HookDef, enemy: Enemy | null): void {
  const to = enemy ?? hook;
  startHaul(world, { by: 'hook', to, target: hook.target, speed: pull, safe: false });
}

/** A small enemy comes in, held still by the line. */
function reel(
  world: World,
  hook: Hook,
  arm: GunSettings,
  def: HookDef,
  up: boolean,
  stats: MechStats,
): void {
  const { player, tuning, arena } = world;
  const enemy = enemyBy(world, hook.target);
  if (!enemy || hook.age > stepsIn(tuning.melee.haulMs)) {
    enter(hook, 'back');
    return;
  }
  stagger(enemy, tuning.stagger.ms);
  const dx = player.x - enemy.x;
  const dy = player.y - enemy.y;
  const distance = Math.hypot(dx, dy);
  const rest = distance - besideIt(world, stats, enemy);
  const { x, y } = enemy;
  if (rest > 0) {
    const share = Math.min(rest, def.pull / STEPS_PER_SECOND) / distance;
    push(enemy, dx * share, dy * share, arena);
  }
  stay(hook, enemy);
  const stuck = Math.hypot(enemy.x - x, enemy.y - y) < STUCK;
  if (rest > def.pull / STEPS_PER_SECOND && !stuck) return;
  if (rest > def.pull / STEPS_PER_SECOND) {
    enter(hook, 'back');
    return;
  }
  // The line has turned it about, so its plate stops nothing.
  meleeHit(world, arm, enemy, def.damage, null, stats);
  world.tally.hookStrikes += 1;
  greet(world, enemy, stats, true);
  if (def.tether && up) {
    enter(hook, 'hold');
    return;
  }
  throwEnemy(enemy, Math.atan2(-dy, -dx), tuning.melee.hookParting, 0);
  dropHook(hook);
}

/** It pulls you along: haul.ts moves the mech, and this sees how it ends. */
function follow(world: World, hook: Hook, arm: GunSettings, def: HookDef, stats: MechStats): void {
  const { player } = world;
  const { haul } = player;
  const enemy = enemyBy(world, hook.target);
  if (enemy) stay(hook, enemy);
  // A dash, a rush or another hook has taken over.
  if (haul?.by !== 'hook') {
    dropHook(hook);
    return;
  }
  if (isHauled(haul)) return;
  if (enemy && haul.ended === 'there') {
    if (meleeHit(world, arm, enemy, def.damage, player, stats)) world.tally.hookStrikes += 1;
    greet(world, enemy, stats, false);
  }
  if (def.sling !== undefined) flyOn(world, hook, def.sling);
  player.haul = null;
  dropHook(hook);
}

/** Less than this share of the way left over, and there is nowhere to fly on to. */
const LEAST_WAY = 0.25;

/** The pull's speed goes on the way you steer: past what it brought you to, but never into that. */
function flyOn({ player, tally }: World, hook: Hook, px: number): void {
  const { steer } = player.gear;
  if (!steer) return;
  const far = Math.max(1, Math.hypot(hook.x - player.x, hook.y - player.y));
  const [nx, ny] = [(hook.x - player.x) / far, (hook.y - player.y) / far];
  const into = Math.max(0, steer.x * nx + steer.y * ny);
  const way = { x: steer.x - into * nx, y: steer.y - into * ny };
  const share = Math.hypot(way.x, way.y);
  if (share < LEAST_WAY) return;
  addShove(player.kick, Math.atan2(way.y, way.x), px * Math.min(1, share));
  tally.slings += 1;
}

/** What it caught hangs between you and the bullets, until you let go or the line gives out. */
function hold(world: World, hook: Hook, { tether }: HookDef, up: boolean, stats: MechStats): void {
  const { player, tuning } = world;
  const enemy = enemyBy(world, hook.target);
  if (!enemy || !tether) {
    dropHook(hook);
    return;
  }
  const far = enemy.def.radius + stats.player.bodyRadius + tether.gap;
  const kept = stopWith(world, enemy, far);
  stay(hook, enemy);
  stagger(enemy, tuning.stagger.ms);
  if (kept && up && hook.age <= stepsIn(tether.ms)) return;
  if (kept) throwEnemy(enemy, player.aim, tether.throws, 0);
  dropHook(hook);
}

function goHome({ player }: World, hook: Hook, def: HookDef): void {
  const dx = player.x - hook.x;
  const dy = player.y - hook.y;
  const distance = Math.hypot(dx, dy);
  // Empty, it comes in faster than it went out.
  const stride = (def.speed * 1.5) / STEPS_PER_SECOND;
  if (distance <= stride) {
    dropHook(hook);
    return;
  }
  hook.x += (dx / distance) * stride;
  hook.y += (dy / distance) * stride;
}

const stay = (hook: Hook, { x, y }: Enemy): void => {
  hook.x = x;
  hook.y = y;
};
