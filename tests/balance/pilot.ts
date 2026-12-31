import type { Point } from '../../src/data/schemas';
import { noCrates } from '../../src/sim/arena';
import type { MechStats } from '../../src/sim/build';
import { dashesLeft } from '../../src/sim/dash';
import type { Enemy } from '../../src/sim/enemies';
import { NO_INPUT, type PlayerInput } from '../../src/sim/player';
import { Rng } from '../../src/sim/rng';
import { shieldPace } from '../../src/sim/shield';
import { bulletPace } from '../../src/sim/backs';
import { perSlot } from '../../src/sim/slots';
import { stepsIn } from '../../src/sim/time';
import { statsOf, type World } from '../../src/sim/world';
import { judge, type Plan, type Rules, type Verdict } from './check';
import {
  easing,
  leadPoint,
  mostCharged,
  onScreen,
  pickTarget,
  profileOf,
  type Profile,
} from './gunner';
import { buildHazards } from './hazardsBuild';
import { createHazards, emptyHazards } from './hazards';
import { DIRECTIONS, newPlan, STAND, walkPlan } from './moves';
import { backWanted } from './pilotBack';
import { meleeTrigger } from './pilotMelee';
import { PilotWalker } from './pilotParts';
import { shootValue } from './pilotCost';
import { isPlated } from './plates';
import { inSight } from './runWalk';
import { takeSeen, type Seen } from './seen';
import type { Skill } from './skills';

/**
 * A player for measuring by. It sees only what a person could, a reaction
 * time late. Every few steps it tries 16 ways to walk and standing still, and
 * a dash in each way when one is ready, against where everything that can
 * hurt it will be, and takes the way that is hurt least and shoots best.
 * It reads only the world, with a generator of its own, so the same seed and
 * skill always play the same.
 */

const STEP_MS = 1000 / 60;
const steps = (ms: number): number => Math.max(1, Math.round(ms / STEP_MS));

export class Pilot {
  readonly walker: PilotWalker;
  private readonly rng: Rng;
  private readonly hz = createHazards();
  private readonly verdicts: Verdict[] = Array.from({ length: DIRECTIONS * 2 + 1 }, () => ({
    hits: 0,
    soft: 0,
    first: Infinity,
  }));
  private readonly sets = new Map<number, Plan[]>();
  private queue: Seen[] = [];
  private stats: MechStats | null = null;
  private way = STAND;
  private dashNow = false;
  private abilityNow = false;
  private target: Enemy | null = null;
  private seeing = false;
  private err = 0;
  private profile: Profile | null = null;
  private easingOn = false;
  private lastFight = -10;
  private enemyHits = 0;
  private hitless = 0;
  private noLine = 0;
  /** The last decision, for tests and for reading how it plays. */
  last = { hits: 0, first: Infinity, dash: false, calm: true, way: STAND };

  constructor(
    private readonly world: World,
    readonly skill: Skill,
    seed: number,
    straight = false,
    fixed = false,
  ) {
    this.walker = new PilotWalker(world, straight, fixed);
    this.rng = new Rng((seed * 2654435761 + steps(skill.seeMs) * 40503 + 977) >>> 0);
  }

  /** What it does in the next step. */
  input(): PlayerInput {
    return this.walker.input(() => this.fightInput());
  }

  private gauss(): number {
    return Math.sqrt(-2 * Math.log(1 - this.rng.next())) * Math.cos(2 * Math.PI * this.rng.next());
  }

  /** What it does in a step of a fight: for a world that is not a run. */
  fightInput(): PlayerInput {
    const { world, skill } = this;
    const { tick, tally, player } = world;
    if (tick - this.lastFight > 2) this.begin();
    this.lastFight = tick;
    if (!this.stats || tick % 6 === 0) this.stats = statsOf(world);
    const stats = this.stats;
    this.hitless = tally.enemyHits === this.enemyHits ? this.hitless + 1 : 0;
    this.enemyHits = tally.enemyHits;
    // What it sees now is kept to be acted on a reaction time later.
    const think = steps(skill.thinkMs);
    const late = steps(skill.seeMs);
    if ((tick + late) % think === 0) {
      this.queue.push(takeSeen(world, stats.sight !== null));
      if (this.queue.length > Math.ceil(late / think) + 2) this.queue.shift();
    }
    const profile = (this.profile =
      this.profile && tick % 30 !== 0 ? this.profile : profileOf(world, stats));
    if (!this.target || !world.enemies.includes(this.target) || tick % think === 0)
      this.aim(profile);
    if (tick % think === 0) this.decide(stats, profile);
    const { target } = this;
    const go = this.way === STAND ? { x: 0, y: 0 } : this.heading(this.way);
    let aimAt: Point | null = null;
    if (target) {
      const lead = leadPoint(world, target, profile, skill);
      const [dx, dy] = [lead.x - player.x, lead.y - player.y];
      const [c, s] = [Math.cos(this.err), Math.sin(this.err)];
      aimAt = { x: player.x + dx * c - dy * s, y: player.y + dx * s + dy * c };
    }
    const out: PlayerInput = {
      ...NO_INPUT,
      moveX: go.x,
      moveY: go.y,
      aimAt,
      fire: this.shoots(stats, profile),
      dash: this.dashNow,
      ability: this.abilityNow,
    };
    this.dashNow = this.abilityNow = false;
    return out;
  }

  private heading(way: number): Point {
    const a = (way * 2 * Math.PI) / DIRECTIONS;
    return { x: Math.cos(a), y: Math.sin(a) };
  }

  /** A new fight, or one it was out of: nothing is remembered of the last. */
  private begin(): void {
    this.queue = [];
    this.target = null;
    this.way = STAND;
    this.hitless = 0;
  }

  /** Whom to shoot, and how far its aim is off. Of the enemies it cannot see, it goes toward the nearest arrow. */
  private aim(profile: Profile): void {
    const { world, skill } = this;
    const seen = onScreen(world);
    this.seeing = seen.length > 0;
    this.target = pickTarget(world, this.seeing ? seen : world.enemies, this.target);
    // Drifts: the last error carries on, with a little more.
    const sd = (skill.aimDeg * Math.PI) / 180;
    this.err = this.err * 0.85 + sd * Math.sqrt(1 - 0.85 * 0.85) * this.gauss();
    void profile;
  }

  /** Whether to hold the trigger now. */
  private shoots(stats: MechStats, profile: Profile): boolean {
    const { world, skill, target } = this;
    const { player, arena } = world;
    this.easingOn = easing(world, stats, this.easingOn, skill);
    if (!target || !this.seeing) return false;
    const reach = Math.hypot(target.x - player.x, target.y - player.y);
    let line = !profile.needsLine || inSight(arena, player, target, 8);
    this.noLine = line ? 0 : this.noLine + 1;
    // A crate in the way is shot through only when nothing else gets it a line.
    if (!line && this.noLine > 120 && inSight(noCrates(arena), player, target, 8)) line = true;
    if (!line || reach > profile.hi + 160 || this.easingOn || isPlated(target, player))
      return false;
    const gap = reach - target.def.radius;
    if (profile.melee || gap <= (profile.strikes ?? 0)) return meleeTrigger(world, stats, gap);
    const charge = mostCharged(world, stats);
    // A full charge is let go, one step.
    return !(charge >= 0.95);
  }

  /** The plans of this many steps, made once. */
  private plansOf(n: number): Plan[] {
    let set = this.sets.get(n);
    if (!set)
      this.sets.set(n, (set = Array.from({ length: DIRECTIONS * 2 + 1 }, () => newPlan(n))));
    return set;
  }

  private decide(stats: MechStats, profile: Profile): void {
    const { world, skill, hz, rng } = this;
    const { player, arena } = world;
    const look = steps(skill.lookMs);
    const late = steps(skill.seeMs);
    const seen = [...this.queue].reverse().find((s) => world.tick - s.tick >= late) ?? null;
    emptyHazards(hz);
    const stride = stats.player.moveSpeed / 60;
    const ready = dashesLeft(player.dash, stats.dash) > 0;
    const reach = Math.min(320, stride * look + (ready ? stats.dash.distance : 0) + 12);
    if (seen) {
      const frame = {
        arena,
        seen,
        dd: world.tick - seen.tick,
        px: player.x,
        py: player.y,
        reach,
        horizon: look,
        pace: world.enemyBullets.pace,
        skill,
      };
      buildHazards(frame, hz);
    }
    const calm = hz.n === 0 && hz.coming.length === 0 && hz.homers.length === 0;
    const n = calm ? Math.min(look, 18) : look;
    const rules = this.rules(stats, n);
    const set = this.plansOf(n);
    const pace = shieldPace(player.weapon, stats.guns);
    const route = this.route();
    const cost: number[] = [];
    for (let way = 0; way <= STAND; way++) {
      walkPlan(world, stats, way, false, pace, set[way]);
      judge(set[way], hz, rules, this.verdicts[way]);
      cost.push(this.cost(way, set[way], this.verdicts[way], profile, route));
    }
    let pick = argmin(cost);
    // A person sometimes takes some other move than the best, and not always a good one.
    if (rng.next() < skill.lapse)
      pick = (pick + 1 + Math.floor(rng.next() * DIRECTIONS)) % (DIRECTIONS + 1);
    let verdict = this.verdicts[pick];
    let dash = false;
    const near = steps(skill.dashWithinMs);
    if (ready && verdict.hits > 0.4 && verdict.first <= near && rng.next() >= skill.dashForgets) {
      const dashed: number[] = [];
      for (let way = 0; way < DIRECTIONS; way++) {
        const v = this.verdicts[STAND + 1 + way];
        const ok = walkPlan(world, stats, way, true, pace, set[STAND + 1 + way]);
        if (ok) judge(set[STAND + 1 + way], hz, rules, v);
        dashed.push(ok ? this.cost(way, set[STAND + 1 + way], v, profile, route) : Infinity);
      }
      const best = argmin(dashed);
      if (dashed[best] < Infinity && this.verdicts[STAND + 1 + best].hits < verdict.hits - 0.4) {
        pick = best;
        dash = true;
        verdict = this.verdicts[STAND + 1 + best];
      }
    }
    if (this.hitless > 900 && this.target) pick = route ?? pick;
    this.way = pick;
    this.dashNow = dash;
    if (!dash) this.abilityNow = backWanted(world, stats, hz, verdict, skill, rng);
    this.last = { hits: verdict.hits, first: verdict.first, dash, calm, way: pick };
  }

  /** The way to walk toward the target by the cleared route, as one of the 16, when it has no clear line. */
  private route(): number | null {
    const { target, world } = this;
    if (!target) return null;
    const { player, arena } = world;
    if (inSight(arena, player, target, 14)) return null;
    const go = this.walker.toward(target);
    const way = Math.round((Math.atan2(go.y, go.x) / (2 * Math.PI)) * DIRECTIONS);
    return (way + DIRECTIONS) % DIRECTIONS;
  }

  private rules(stats: MechStats, n: number): Rules {
    const { player } = this.world;
    const warp = new Float64Array(n + 1);
    for (let k = 1; k <= n; k++) {
      // Each back part as it will be then, `k` steps on. A core that holds the room is not foreseen.
      const then = perSlot((slot) => {
        const back = player.backs[slot];
        const { age } = back.still;
        return { ...back, still: { ...back.still, age: age === null ? null : age + k } };
      });
      warp[k] = warp[k - 1] + bulletPace(then, stats.backs);
    }
    return {
      arena: this.world.arena,
      hb: stats.player.hitboxRadius,
      after: stepsIn(stats.armour.hitInvulnMs),
      warp,
    };
  }

  /** What a way costs: the harm first, then how well it shoots from there. Less is better. */
  private cost(
    way: number,
    plan: Plan,
    v: Verdict,
    profile: Profile,
    route: number | null,
  ): number {
    const k = Math.min(plan.steps, 15);
    const shoot = shootValue(this.world, this.target, profile, plan.xs[k], plan.ys[k], way, route);
    return v.hits * 100 + v.soft * 4 - shoot - (way === this.way ? 0.3 : 0);
  }
}

function argmin(values: readonly number[]): number {
  let best = 0;
  for (let i = 1; i < values.length; i++) if (values[i] < values[best]) best = i;
  return best;
}
