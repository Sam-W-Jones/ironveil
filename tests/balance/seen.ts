import type { AttackDef, PatternDef } from '../../src/data/schemas';
import { isLocked, windupSteps } from '../../src/sim/attacks';
import { isActive, type Enemy } from '../../src/sim/enemies';
import { timesOf } from '../../src/sim/windups';
import { turnRateOf, turnsItself } from '../../src/sim/turning';
import type { World } from '../../src/sim/world';

/**
 * What a person could see of the room at one moment: only what is on the
 * screen. The view is 960 by 540 round the mech (tuning.view), pushed back
 * inside the room where the room is near. The pilot decides from a snapshot
 * taken a little while ago, so what is new to it is late by its reaction time.
 */

const VIEW_W = 960;
const VIEW_H = 540;

/** The part of the room on the screen when the mech is at (x, y). */
export function viewAt(world: World, x: number, y: number) {
  const { width, height } = world.arena;
  const left = Math.max(0, Math.min(width - VIEW_W, x - VIEW_W / 2));
  const top = Math.max(0, Math.min(height - VIEW_H, y - VIEW_H / 2));
  return { left, top, right: left + VIEW_W, bottom: top + VIEW_H };
}

/** The numbers kept of each enemy bullet, in a flat array. */
export const BULLET = {
  x: 0,
  y: 1,
  vx: 2,
  vy: 3,
  r: 4,
  dmg: 5,
  range: 6,
  life: 7,
  homing: 8,
  size: 9,
};

/** One enemy as it showed, with what its warning said. */
export interface SeenEnemy {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  /** Per step, from how it moved in the last. */
  readonly vx: number;
  readonly vy: number;
  readonly radius: number;
  readonly contact: number;
  readonly active: boolean;
  readonly attack: AttackDef | null;
  /** Steps until the attack comes, from a windup that is on. Null when none is. */
  readonly launchIn: number | null;
  readonly lane: { readonly angle: number; readonly length: number } | null;
  readonly charge: { readonly dirX: number; readonly dirY: number; readonly left: number } | null;
  readonly pattern: PatternDef | null;
  /** Steps until each volley still to come, from the first. */
  readonly due: readonly number[];
  readonly skew: number;
  /** Which way it faces, and how far it turns a step by itself (0 when it faces you). */
  readonly facing: number;
  readonly turn: number;
  /** Where its aim is held, and for how many steps it still follows you: 0 when it is locked. */
  readonly aimX: number;
  readonly aimY: number;
  readonly followFor: number;
  /** A stable number for the warning it is showing, so that reading it is settled once. */
  readonly warnKey: number;
}

export interface Seen {
  readonly tick: number;
  /** BULLET.size numbers a bullet, `count` of them. */
  readonly bullets: Float64Array;
  readonly count: number;
  readonly shells: readonly {
    x: number;
    y: number;
    left: number;
    radius: number;
    damage: number;
    /** What bursts where it lands, and the way it was flying. */
    burst: PatternDef | null;
    heading: number;
  }[];
  readonly enemies: readonly SeenEnemy[];
  /** Enemies off the screen, which show as arrows at its edge. */
  readonly arrows: readonly { x: number; y: number }[];
}

/** Whether the arc of the room a bullet is in could be seen from `view`. */
const inside = (v: ReturnType<typeof viewAt>, x: number, y: number, pad: number): boolean =>
  x > v.left - pad && x < v.right + pad && y > v.top - pad && y < v.bottom + pad;

export function takeSeen(world: World, sight: boolean): Seen {
  const { player, enemyBullets: b, shells, enemies, content, tuning } = world;
  const view = viewAt(world, player.x, player.y);
  const data = new Float64Array(b.count * BULLET.size);
  let n = 0;
  for (let i = 0; i < b.count; i++) {
    // What a person cannot tell from a real one, unless the head they wear shows it.
    if (sight && b.phantom[i] > 0) continue;
    if (!inside(view, b.x[i], b.y[i], b.radius[i])) continue;
    const k = n * BULLET.size;
    data[k] = b.x[i];
    data[k + 1] = b.y[i];
    data[k + 2] = b.vx[i];
    data[k + 3] = b.vy[i];
    data[k + 4] = b.radius[i];
    data[k + 5] = b.damage[i] > 0 ? b.damage[i] : 1;
    data[k + 6] = b.range[i];
    data[k + 7] = b.life[i];
    data[k + 8] = b.homing[i];
    n += 1;
  }
  const lands = shells
    .filter((s) => s.side === 'enemy' && s.age < s.steps)
    .map((s) => ({
      x: s.x1,
      y: s.y1,
      left: s.steps - s.age,
      radius: s.radius,
      damage: s.damage,
      burst: s.burst ? (content.patterns.get(s.burst) ?? null) : null,
      heading: Math.atan2(s.y1 - s.y0, s.x1 - s.x0),
    }));
  const seen: SeenEnemy[] = [];
  const arrows: { x: number; y: number }[] = [];
  for (const e of enemies) {
    if (!inside(view, e.x, e.y, e.def.radius)) arrows.push({ x: e.x, y: e.y });
    else seen.push(seeEnemy(e, content.patterns, tuning.enemies));
  }
  return { tick: world.tick, bullets: data, count: n, shells: lands, enemies: seen, arrows };
}

function seeEnemy(
  e: Enemy,
  patterns: ReadonlyMap<string, PatternDef>,
  rules: World['tuning']['enemies'],
): SeenEnemy {
  const { attack, windup, emitter } = e;
  const pattern =
    attack?.kind === 'fire' ? (emitter.pattern ?? patterns.get(attack.patternId) ?? null) : null;
  const winding = attack !== null && windup !== null;
  // A charge that follows another has a windup and a lock of its own.
  const times = timesOf(e) ?? attack;
  const launchIn = winding ? windupSteps(times!) - windup : null;
  const due: number[] = [];
  if (pattern && attack?.kind === 'fire' && (winding || emitter.pattern)) {
    // The step a volley fires in: the first with age × 1000 >= k × interval × 60.
    const per = (pattern.volleyIntervalMs * 60) / 1000;
    for (let k = winding ? 0 : emitter.fired; k < pattern.volleys && due.length < 40; k++) {
      due.push(
        winding
          ? launchIn! + Math.ceil(k * per)
          : 1 + Math.max(0, Math.ceil(k * per - emitter.age)),
      );
    }
  }
  const lockSteps = times ? Math.ceil((times.lockMs * 60) / 1000) : 0;
  const follow = isLocked(e)
    ? 0
    : lockSteps > 0
      ? Math.max(0, windupSteps(times!) - (windup ?? 0) - lockSteps)
      : 1e9;
  return {
    id: e.id,
    x: e.x,
    y: e.y,
    vx: e.x - e.prevX,
    vy: e.y - e.prevY,
    radius: e.def.radius,
    contact: e.charge && attack?.kind === 'charge' ? attack.contactDamage : e.def.contactDamage,
    active: isActive(e, rules) && e.pause === 0,
    attack,
    launchIn,
    lane: e.warning?.kind === 'lane' ? { angle: e.warning.angle, length: e.warning.length } : null,
    charge: e.charge ? { dirX: e.charge.dirX, dirY: e.charge.dirY, left: e.charge.left } : null,
    pattern,
    due,
    skew: e.skew,
    facing: e.facing,
    turn: turnsItself(e) ? (e.turn * turnRateOf(e)) / 60 : 0,
    aimX: e.aimX,
    aimY: e.aimY,
    followFor: follow,
    warnKey: e.id * 7919 + (e.age - (windup ?? 0)),
  };
}
