import type { Point } from '../../src/data/schemas';
import { bodyFits } from '../../src/sim/body';
import { isShielded, isTarget, type Enemy } from '../../src/sim/enemies';
import { plateOf } from '../../src/sim/enemy';
import { isOverheated } from '../../src/sim/heat';
import { NO_INPUT, type PlayerInput } from '../../src/sim/player';
import { currentRoom } from '../../src/sim/runState';
import { STEPS_PER_SECOND } from '../../src/sim/time';
import { step, type World } from '../../src/sim/world';
import { isPlated, isScreened, offFront } from '../balance/plates';
import { BODY, RunWalker, inSight } from '../balance/runWalk';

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
  /** Its way through the run between fights: shared with the pilot. */
  private readonly walker: RunWalker;

  constructor(
    private readonly world: World,
    straight = false,
  ) {
    this.walker = new RunWalker(world, straight);
  }

  /** What it does in the next step. */
  input(): PlayerInput {
    return this.walker.input(() => this.fight());
  }

  /** Where to go to reach `goal` round the cover. */
  private toward(goal: Point): Point {
    return this.walker.toward(goal);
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
}

/** A way to walk for a spell, then the next of eight round the compass: for a bot that is stuck. */
function wander(tick: number): Point {
  const angle = (Math.floor(tick / 45) * Math.PI) / 4;
  return { x: Math.cos(angle), y: Math.sin(angle) };
}
