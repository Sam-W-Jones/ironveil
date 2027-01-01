import { Group } from 'three';
import type { Tuning } from '../config/tuning';
import type { EnemyDef, Point } from '../data/schemas';
import type { Enemy } from '../sim/enemies';
import { isSecond } from '../sim/pair';
import type { BossFall, Run } from '../sim/runState';
import { STEPS_PER_SECOND } from '../sim/time';
import type { World } from '../sim/world';
import type { EnemyBody } from './enemyBody';
import { burstTimes, FallBursts } from './fallBursts';
import { repaint, standBack, standLast } from './lastStand';
import type { Moment } from './moment';
import type { StagedEnemy } from './staging';
import type { HotLooks } from './tone';
import { Wreck, type WreckSite } from './wreck';
import { clearSpot } from './wreckSpots';

/**
 * A boss's end (plan, Phase 7). Light breaks out along its seams and spreads,
 * a chain of bursts runs across it and flings off its plates and limbs, and
 * the last one takes what is left. Its wreck cools, goes dark, and lies there
 * until you leave the room. All of it goes by how many steps ago it was
 * destroyed, so it is the same at any frame rate and holds still when paused.
 *
 * A scripted scene may give it a last thing to do first: until then it stands
 * whole where the scene has it.
 */

export { burstTimes };

/** A body to take apart, where it stood, and how to give it back. */
export interface Fallen extends Point {
  /** Who wore it, or null for one that was never seen. */
  readonly enemy: Enemy | null;
  readonly body: EnemyBody;
  /** Room pixels for one unit of its model. */
  readonly unit: number;
  readonly giveBack: () => void;
}

/** What a boss's fall shows now, for the tests. */
export interface FallReport {
  /** How far through it is: 1 once only the wreck is left. */
  readonly share: number;
  /** How many pieces it is in, and how many of them have broken off. */
  readonly pieces: number;
  readonly loose: number;
}

/** How long the seams take to go out after the last burst, and the metal to go dark. */
const COOLING = 0.9;

interface Falling {
  readonly fall: BossFall;
  /** The room it is in. Not by its arena: a change of setting builds that again. */
  readonly run: Run | null;
  readonly room: string;
  readonly def: EnemyDef;
  /** What comes apart: one body, or both of a pair. */
  readonly halves: readonly Half[];
  /** The simulation's step, and how old the fall was, when last drawn. */
  tick: number;
  age: number;
}

interface Half {
  readonly fallen: Fallen;
  readonly second: boolean;
  /** Whether a scene has had it stand, and maybe somewhere else than where it was destroyed. */
  stood: boolean;
  /** Its pieces, or null until it comes apart. */
  broken: { readonly site: WreckSite; readonly wreck: Wreck } | null;
  /** The bursts that have thrown their sparks. */
  thrown: number;
  /** How far a scripted scene has shown it ahead of the simulation, which stands still meanwhile, in seconds. */
  ahead: number;
}

/** Which room of a run the mech is in. */
const roomOf = ({ run }: World): string => (run ? `${run.sector} ${run.roomId}` : '');

export class BossFalls {
  readonly root = new Group();
  private now: Falling | null = null;
  /** What was drawn before `renew`, to go on from. */
  private was: Falling | null = null;
  private readonly bursts = new FallBursts();

  /**
   * Draws the boss coming apart, or the wreck it left. `claim` gives the body
   * it wore, or one made for it if it was never seen. A pair wore two.
   */
  draw(moment: Moment, looks: HotLooks, claim: (fall: BossFall) => readonly Fallen[]): void {
    const { world, alpha, tuning } = moment;
    const fall = world.run?.fall ?? null;
    if (this.now && !this.isStill(this.now, world, fall)) this.clear();
    const was = this.was && this.isStill(this.was, world, fall) ? this.was : null;
    this.was = null;
    const next = fall ?? was?.fall;
    if (!this.now && next) this.begin(next, claim(next), moment, was);
    const { now } = this;
    if (!now) return;
    now.age = fall ? fall.age : now.age + world.tick - now.tick;
    now.tick = world.tick;
    // Like everything else, it is drawn a moment before the step it is in has ended.
    const played = Math.max(0, now.age - 1 + alpha) / STEPS_PER_SECOND;
    for (const half of now.halves) {
      const { fallen } = half;
      const share = moment.staging?.fallen(half.second) ?? 0;
      const last = (fallen.enemy && moment.staging?.enemy(fallen.enemy)) ?? null;
      if (last && share <= 0) {
        this.mend(half);
        standLast(fallen, now.def, last, moment);
        half.stood = true;
        continue;
      }
      half.ahead = Math.max(half.ahead, (share * tuning.run.bossFallMs) / 1000 - played);
      const seconds = played + half.ahead;
      const { site, wreck } = (half.broken ??= this.breakUp(half, now, last, moment));
      wreck.pose(seconds);
      // From near, its burning edges are all of the picture: with less light they do not flicker as it turns.
      const near = moment.staging ? 1 - moment.staging.home : 0;
      const lit = 1 - near * (1 - tuning.scenes.seams);
      this.paint(fallen, site, now.def.model, seconds, lit, tuning);
      half.thrown = this.bursts.draw(
        wreck,
        site,
        now.def.model.tint,
        half.thrown,
        seconds,
        looks,
        moment,
      );
    }
  }

  /** Lets a scene have a body whole for longer. It may be in pieces already, as the scene begins a frame late. */
  private mend(half: Half): void {
    if (!half.broken) return;
    half.broken.wreck.mend();
    half.broken = null;
    half.thrown = half.ahead = 0;
    repaint(half.fallen);
  }

  /** What it shows, for the tests, or null with no fall and no wreck. */
  report(): FallReport | null {
    if (!this.now) return null;
    const { halves, age } = this.now;
    const report = { share: 1, pieces: 0, loose: 0 };
    for (const { broken, ahead } of halves) {
      const seconds = age / STEPS_PER_SECOND + ahead;
      if (!broken) report.share = 0;
      const { settled, pieces } = broken?.wreck ?? { settled: 1, pieces: [] };
      report.share = Math.min(report.share, seconds / settled);
      report.pieces += pieces.length;
      const { times } = broken?.site ?? { times: [] };
      report.loose += pieces.filter(({ burst }) => times[burst] <= seconds).length;
    }
    return report;
  }

  /** Takes it all away, and gives the body back whole. */
  clear(): void {
    if (!this.now) return;
    for (const { broken, fallen } of this.now.halves) {
      broken?.wreck.mend();
      repaint(fallen);
      fallen.giveBack();
    }
    this.now = null;
  }

  /** Gives the body back like `clear`, but the next draw goes on as before, with another body. */
  renew(): void {
    const { now } = this;
    this.clear();
    this.was = now;
  }

  /** Whether what is drawn is still what there is: the same room, and the same fall or none after it. */
  private isStill(
    { run, room, tick, age, fall }: Falling,
    world: World,
    next: BossFall | null,
  ): boolean {
    if (world.run !== run || roomOf(world) !== room || world.tick < tick) return false;
    return next === null || (next.enemyId === fall.enemyId && next.age >= age);
  }

  private begin(
    fall: BossFall,
    bodies: readonly Fallen[],
    { world }: Moment,
    was: Falling | null,
  ): void {
    const def = world.content.enemies.get(fall.enemyId);
    if (bodies.length === 0 || !def) return;
    this.now = {
      ...{ fall, def },
      run: world.run,
      room: roomOf(world),
      halves: bodies.map((fallen, i) => ({
        fallen,
        second: fallen.enemy !== null && isSecond(fallen.enemy),
        stood: was?.halves[i]?.stood ?? false,
        broken: null,
        thrown: was?.halves[i]?.thrown ?? 0,
        ahead: was?.halves[i]?.ahead ?? 0,
      })),
      tick: was?.tick ?? world.tick,
      age: was?.age ?? fall.age,
    };
  }

  /** Breaks one body into its share of the pieces, where a scene has it or where it was destroyed. */
  private breakUp(
    { fallen, stood }: Half,
    { def, fall, halves }: Falling,
    staged: StagedEnemy | null,
    moment: Moment,
  ): NonNullable<Half['broken']> {
    const { world, tuning, space, mesh } = moment;
    const { fall: look } = tuning;
    const { unit, body } = fallen;
    const { x, y } = staged ?? fallen;
    const { radius } = def;
    if (stood && !staged) standBack(fallen, def, moment);
    const seconds = tuning.run.bossFallMs / 1000;
    const times = burstTimes(look).map((share) => share * seconds);
    const last = times[times.length - 1];
    const site: WreckSite = {
      x,
      y,
      radius,
      space,
      look: { ...look, pieces: Math.round(look.pieces / halves.length) },
      unit,
      seed: 1 + Math.round(Math.abs(x) + Math.abs(y) * 31),
      times,
      sunk: (time) => Math.min(1, last > 0 ? time / last : 1),
      // Off the parts, which lie round the one that the simulation says fell.
      clear: (spot, reach) => clearSpot(spot, reach, fall, radius, world),
    };
    const wreck = new Wreck(body, site, mesh.shadow !== false);
    for (const { mesh: piece } of wreck.pieces) this.root.add(piece);
    return { site, wreck };
  }

  /** Lights its seams, more and more until the last burst, and then lets it go dark. */
  private paint(
    { body }: Fallen,
    site: WreckSite,
    { gloss }: EnemyDef['model'],
    seconds: number,
    lit: number,
    { fall: look }: Tuning,
  ): void {
    const last = site.times[site.times.length - 1];
    const heat = last > 0 ? Math.min(1, seconds / last) : 1;
    const cooled = Math.min(1, Math.max(0, seconds - last) / COOLING);
    // With the flashes off they are dimmer, too. They swell once and die once, and never flash.
    const bright = look.seamLight * (0.5 + 0.5 * look.flash) * lit;
    for (const skin of body.skins) {
      skin.uncut();
      skin.flash = skin.struck = 0;
      skin.setSeamColour(look.seamColor, bright * (1 - cooled) ** 2);
      skin.seams = cooled < 1 ? heat : 0;
      skin.glow = heat * (1 - cooled) * lit;
      skin.offline = look.dark * cooled;
      skin.lights = 1 - cooled;
      // Burnt metal does not shine: a polished one would be black on a dark floor.
      skin.setGloss(gloss * (1 - cooled));
    }
  }
}
