import type { Point } from '../../src/data/schemas';
import type { Arena } from '../../src/sim/arena';
import { bodyFits } from '../../src/sim/body';
import { circleTouchesRect } from '../../src/sim/collision';
import { zoneRect } from '../../src/sim/doors';
import { isShielded, isTarget, type Enemy } from '../../src/sim/enemies';
import { plateOf } from '../../src/sim/enemy';
import { isOverheated } from '../../src/sim/heat';
import { actionFor } from '../../src/sim/interact';
import { SIDES, type RoomId, type Side } from '../../src/sim/map';
import { NO_INPUT, type PlayerInput } from '../../src/sim/player';
import type { Refit } from '../../src/sim/refit';
import { currentRoom, type Run } from '../../src/sim/runState';
import { STEPS_PER_SECOND } from '../../src/sim/time';
import { step, type World } from '../../src/sim/world';

/**
 * A simple player for whole runs. It keeps its distance, steps out of the
 * way of bullets as best it can, shoots the nearest enemy, visits every room
 * with the boss last (or goes straight for the boss), and rides the lift. It is no measure of how hard a run
 * is: it is here to prove that a run can always be finished.
 *
 * It reads only the world, so the same seed always plays the same way.
 */

/** One fight, as the bot played it. */
export interface FightRecord {
  readonly sector: number;
  readonly encounterId: string;
  /** From its first wave to its last kill. */
  readonly seconds: number;
  /** Hits the mech took in it. */
  readonly hits: number;
  /** The parts it wore into it, by id. */
  readonly worn: readonly string[];
}

/** Seconds with no hit landed, in a fight, after which the bot tries other ways to move. */
const UNSTICK = 15;

/** The bot's grid of the room, in pixels a side, for finding its way round cover. */
const CELL = 20;
/** Room for the mech's body, and a little to spare. */
const BODY = 16;
/** How often it thinks about where to go in a fight, in steps. */
const THINK = 6;
/** How far it likes to be from the enemy it is shooting at. The shortest arm reaches 220. */
const RANGE = 180;
/** How clear of cover its line of fire must be: an arm sits 11 px to one side of the mech. */
const AIM = 16;

interface PlayOptions {
  /** An hour of steps when left out. */
  readonly maxSteps?: number;
  /** In seconds. */
  readonly fightLimit?: number;
  /** Goes straight for the boss by the shortest way, instead of visiting every room first. */
  readonly straight?: boolean;
  /** Told what the bot does before each step, so a test can play it again. */
  readonly onStep?: (input: PlayerInput) => void;
}

/**
 * Plays a run until it ends, or `maxSteps` is up. It stops early at a fight
 * longer than `fightLimit`, which it leaves as the last record.
 */
export function playRun(
  world: World,
  {
    maxSteps = 60 * 60 * STEPS_PER_SECOND,
    fightLimit = Infinity,
    straight,
    onStep,
  }: PlayOptions = {},
): FightRecord[] {
  const bot = new RunBot(world, straight);
  const run = world.run!;
  const fights: FightRecord[] = [];
  let began: number | null = null;
  let hitsThen = 0;
  let wornThen: string[] = [];
  for (let i = 0; i < maxSteps && !run.ended; i++) {
    const { encounterId } = currentRoom(run);
    const input = bot.input();
    onStep?.(input);
    step(world, input);
    if (run.phase === 'fighting') {
      if (began === null) {
        began = i;
        hitsThen = world.tally.playerHits;
        wornThen = Object.values(world.player.build).filter((id): id is string => id !== null);
      }
      if ((i - began) / STEPS_PER_SECOND <= fightLimit) continue;
    }
    if (began === null) continue;
    const seconds = (i - began) / STEPS_PER_SECOND;
    const hits = world.tally.playerHits - hitsThen;
    fights.push({
      sector: run.sector,
      encounterId: encounterId ?? '',
      seconds,
      hits,
      worn: wornThen,
    });
    if (seconds > fightLimit) break;
    began = null;
  }
  return fights;
}

export class RunBot {
  private move: Point = { x: 0, y: 0 };
  /** The enemy it is after, kept until it dies or another is easier to hit, so it never dithers between two. */
  private target: Enemy | null = null;
  /** How many hits it has landed, and the steps since the last. */
  private hits = 0;
  private hitless = 0;
  /** Steps from each cell of the room to the goal, and what it was worked out for. */
  private field = new Map<number, number>();
  private fieldFor = '';
  /** The parts it has seen in the bay. A part it swapped out is new on the floor, so without this it would swap for ever. */
  private readonly tried = new Set<number>();

  constructor(
    private readonly world: World,
    private readonly straight = false,
  ) {}

  /** What it does in the next step. */
  input(): PlayerInput {
    const { world } = this;
    const run = world.run!;
    if (world.refit) {
      for (const item of world.floor.items) this.tried.add(item.id);
      // Take the part it opened on, then leave.
      const take = world.refit.age === 0 && this.canFightWith(world.refit);
      return { ...NO_INPUT, confirm: take, leave: world.refit.age > 0 };
    }
    if (run.transition) return NO_INPUT;
    if (world.enemies.length > 0) return this.fight();
    if (run.phase === 'arriving' || run.phase === 'fighting') return NO_INPUT;
    return this.explore(run);
  }

  /**
   * Whether it would still have a gun to aim with the part shown fitted. It
   * keeps its distance, so a blade, a shield or a drone alone wins it nothing.
   */
  private canFightWith({ selected, salvageId }: Refit): boolean {
    const { player, content, floor } = this.world;
    const shown = floor.items.find((item) => item.id === salvageId);
    if (!shown) return true;
    const after = { ...player.build, [selected]: shown.partId };
    return [after.leftArm, after.rightArm].some((id) => {
      const arm = content.parts.get(id ?? '');
      return arm?.slot === 'arm' && arm.patternId !== undefined && !arm.auto;
    });
  }

  private fight(): PlayerInput {
    const { player, tick, tally, enemies } = this.world;
    this.hitless = tally.enemyHits === this.hits ? this.hitless + 1 : 0;
    this.hits = tally.enemyHits;
    const think = tick % THINK === 0 || !this.target || !enemies.includes(this.target);
    if (think) this.target = this.pickTarget();
    const target = this.target!;
    if (think) this.move = this.bestMove(target);
    // Long with nothing hit it is boxed in, say between cover and a plate, so it tries each way in turn.
    if (this.hitless > UNSTICK * STEPS_PER_SECOND) this.move = wander(tick);
    return {
      ...NO_INPUT,
      moveX: this.move.x,
      moveY: this.move.y,
      aimAt: { x: target.x, y: target.y },
      // Lets go now and then, for arms that fire when the trigger is let go.
      fire: !isOverheated(player.weapon.heat) && tick % 70 !== 0,
    };
  }

  /**
   * The nearest enemy it can shoot from here, or else the one it was after
   * already. A Warden or a boss counts as nearer, and one a Warden shields,
   * or that shows it a plate, as farther off.
   */
  private pickTarget(): Enemy {
    const { player, arena, enemies, tuning } = this.world;
    const far = (enemy: Enemy): number => {
      let distance = Math.hypot(enemy.x - player.x, enemy.y - player.y);
      if (enemy.def.aura || enemy.def.rank === 'boss') distance -= 150;
      if (isShielded(enemy)) distance += 150;
      if (isPlated(enemy, player) || isScreened(enemy, player, enemies)) distance += 200;
      // Nothing hurts one that is still appearing, or a boss between phases.
      if (!isTarget(enemy, tuning.enemies)) distance += 1000;
      return distance;
    };
    const nearest = (some: readonly Enemy[]): Enemy | null =>
      some.reduce<Enemy | null>((a, b) => (a && far(a) <= far(b) ? a : b), null);
    const kept = this.target && enemies.includes(this.target) ? this.target : null;
    if (kept && this.isStale()) return kept;
    const seen = nearest(enemies.filter((enemy) => inSight(arena, player, enemy, AIM)));
    return seen ?? kept ?? nearest(enemies)!;
  }

  /** With nothing hit for a while, it stops being careful and closes in on one enemy. */
  private isStale(): boolean {
    return this.hitless > 5 * STEPS_PER_SECOND;
  }

  /** Of nine ways to go, the one that looks safest and keeps the target in sight, near its range. */
  private bestMove(target: Enemy): Point {
    const { player, arena, enemies, enemyBullets: shots } = this.world;
    const gap = Math.hypot(target.x - player.x, target.y - player.y);
    const plated = plateOf(target) !== undefined;
    // Closing in on a plate gets it nowhere: it goes round instead, near
    // enough to be quicker than the plate turns.
    if ((this.isStale() && gap > 60 && !plated) || !inSight(arena, player, target, AIM))
      return this.toward(target);
    const range = plated ? 95 : RANGE;
    // Only the bullets that could reach it in the time it looks ahead.
    const close: number[] = [];
    for (let i = 0; i < shots.count; i++) {
      if (Math.abs(shots.x[i] - player.x) + Math.abs(shots.y[i] - player.y) < 260) close.push(i);
    }
    let best = { x: 0, y: 0 };
    let bestScore = -Infinity;
    for (let way = 0; way <= 8; way++) {
      const angle = (way * Math.PI) / 4;
      const go = way === 8 ? { x: 0, y: 0 } : { x: Math.cos(angle), y: Math.sin(angle) };
      let score = 0;
      for (const ahead of [6, 14, 22]) {
        // About 3.5 px a step on the starting legs.
        const at = { x: player.x + go.x * 3.5 * ahead, y: player.y + go.y * 3.5 * ahead };
        if (!bodyFits(at, BODY, arena)) score -= 60;
        for (const i of close) {
          const dx = shots.x[i] + shots.vx[i] * ahead - at.x;
          const dy = shots.y[i] + shots.vy[i] * ahead - at.y;
          if (dx * dx + dy * dy < 24 * 24) score -= 40;
        }
        score -= Math.abs(Math.hypot(at.x - target.x, at.y - target.y) - range) / 20;
        if (ahead === 14 && !inSight(arena, at, target, AIM)) score -= 50;
        // Round to where no plate is in the way.
        if (isScreened(target, at, enemies)) score -= 25;
        if (plated) score += 90 * offFront(target, at);
      }
      if (score > bestScore) {
        best = go;
        bestScore = score;
      }
    }
    return best;
  }

  /** With nothing left to fight: repairs, tries parts on, and goes on to the next room or the lift. */
  private explore(run: Run): PlayerInput {
    const { world } = this;
    const { player, floor, arena } = world;
    const action = actionFor(world);
    if (action === 'repair' || action === 'ride') return { ...NO_INPUT, interact: true };
    // Where the bench mends no pips (threat level 6), lost pips are no reason to go to it.
    const pips = world.threat.benchMendsPips && player.armour.lost > 0;
    const damaged = pips || Object.values(player.armour.offline).includes(true);
    if (arena.bench && damaged && !run.rooms[run.roomId].benchUsed) {
      const { x, y, h } = arena.bench;
      return this.walk({ x: x - BODY - CELL, y: y + h / 2 });
    }
    if (action === 'refit' && floor.items.some((item) => !this.tried.has(item.id))) {
      return { ...NO_INPUT, interact: true };
    }
    const side = this.nextDoor(run);
    if (side === null) return run.lift ? this.walk(run.lift) : NO_INPUT;
    const { x, y, w, h } = zoneRect(arena, side, world.tuning.run);
    return this.walk({ x: x + w / 2, y: y + h / 2 }, side);
  }

  /** The door toward the nearest room it has not cleared or seen, the boss last. Null once there is none. */
  private nextDoor(run: Run): Side | null {
    const { rooms } = run.map;
    const done = ({ id, encounterId }: { id: RoomId; encounterId: string | null }): boolean =>
      encounterId === null ? run.rooms[id].visited : run.rooms[id].cleared;
    const bossNext = this.straight || rooms.every((room) => room.kind === 'boss' || done(room));
    // Going straight, nothing but the boss is worth the way: the first room found is the nearest.
    const wanted = (room: (typeof rooms)[number]): boolean =>
      this.straight ? room.kind === 'boss' && !done(room) : !done(room);
    const first = new Map<RoomId, Side | null>([[run.roomId, null]]);
    for (const [id, side] of first) {
      const room = rooms[id];
      if (wanted(room) && (room.kind !== 'boss' || bossNext)) return side;
      for (const way of SIDES) {
        const next = room.doors[way];
        if (next !== undefined && !first.has(next)) first.set(next, side ?? way);
      }
    }
    return null;
  }

  private walk(goal: Point, side: Side | null = null): PlayerInput {
    const { player, arena } = this.world;
    const at = Math.hypot(goal.x - player.x, goal.y - player.y);
    // The last cell of the way is not enough to be on a door: it walks into the wall.
    const push = { north: [0, -1], east: [1, 0], south: [0, 1], west: [-1, 0] } as const;
    if (side && at < CELL * 1.5) return { ...NO_INPUT, moveX: push[side][0], moveY: push[side][1] };
    const go = inSight(arena, player, goal, BODY)
      ? { x: (goal.x - player.x) / Math.max(at, 4), y: (goal.y - player.y) / Math.max(at, 4) }
      : this.toward(goal);
    return { ...NO_INPUT, moveX: go.x, moveY: go.y };
  }

  /** The way to go to get to `goal` round the cover. */
  private toward(goal: Point): Point {
    const { player, arena, run } = this.world;
    const cols = Math.ceil(arena.width / CELL);
    const cellOf = ({ x, y }: Point): number => Math.floor(y / CELL) * cols + Math.floor(x / CELL);
    const middle = (cell: number): Point => ({
      x: ((cell % cols) + 0.5) * CELL,
      y: (Math.floor(cell / cols) + 0.5) * CELL,
    });
    const free = (cell: number): boolean => bodyFits(middle(cell), BODY, arena);
    const end = cellOf(goal);
    const key = `${run?.sector} ${run?.roomId} ${end}`;
    if (key !== this.fieldFor) {
      this.fieldFor = key;
      this.field = new Map([[end, 0]]);
      for (const [cell, steps] of this.field) {
        for (const next of [cell - cols, cell + 1, cell + cols, cell - 1]) {
          // An enemy may stand in a gap narrower than these cells can tell of.
          if (!this.field.has(next) && (free(next) || steps < 2)) this.field.set(next, steps + 1);
        }
      }
    }
    // The farthest cell along the way that it can walk straight to, so legs
    // that glide do not swing from side to side.
    let at = cellOf(player);
    let to = goal;
    for (let ahead = 0; ahead < 8; ahead++) {
      const steps = (cell: number): number => this.field.get(cell) ?? Infinity;
      const next = [at - cols, at + 1, at + cols, at - 1].reduce((a, b) =>
        steps(b) < steps(a) ? b : a,
      );
      if (steps(next) >= steps(at)) break;
      if (ahead > 0 && !inSight(arena, player, middle(next), BODY)) break;
      at = next;
      to = middle(at);
    }
    const length = Math.max(1e-6, Math.hypot(to.x - player.x, to.y - player.y));
    return { x: (to.x - player.x) / length, y: (to.y - player.y) / length };
  }
}

/** A way to walk for a spell, then the next of eight round the compass: for a bot that is stuck. */
function wander(tick: number): Point {
  const angle = (Math.floor(tick / 45) * Math.PI) / 4;
  return { x: Math.cos(angle), y: Math.sin(angle) };
}

/** How far round from an enemy's front a point is: 0 dead ahead, 1 behind it. */
function offFront({ x, y, facing }: Enemy, at: Point): number {
  const off = Math.atan2(at.y - y, at.x - x) - facing;
  return Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) / Math.PI;
}

/** Whether a shot from here would meet an enemy's plate. */
const isPlated = (enemy: Enemy, from: Point): boolean => {
  const plate = plateOf(enemy);
  return plate !== undefined && offFront(enemy, from) < plate.arcDeg / 360;
};

/** Whether another enemy's plate is between it and the one it would shoot. */
const isScreened = (target: Enemy, from: Point, enemies: readonly Enemy[]): boolean =>
  enemies.some((other) => {
    if (other === target || !isPlated(other, from)) return false;
    const x = target.x - from.x;
    const y = target.y - from.y;
    const length = Math.max(1, Math.hypot(x, y));
    const along = ((other.x - from.x) * x + (other.y - from.y) * y) / length;
    const aside = Math.abs((other.x - from.x) * y - (other.y - from.y) * x) / length;
    return along > 0 && along < length && aside < other.def.radius;
  });

/**
 * Whether a circle of `radius` could go straight from one point to the other
 * without meeting cover. It leaves out the ends, since a mech leaning on
 * cover is closer to it than the radius already.
 */
function inSight(arena: Arena, from: Point, to: Point, radius: number): boolean {
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  for (let at = 20; at < length - 20; at += 8) {
    const x = from.x + ((to.x - from.x) * at) / length;
    const y = from.y + ((to.y - from.y) * at) / length;
    if (arena.cover.some((block) => circleTouchesRect(x, y, radius, block))) return false;
  }
  return true;
}
