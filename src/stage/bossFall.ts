import { Group, Vector3 } from 'three';
import type { Tuning } from '../config/tuning';
import type { Point } from '../data/schemas';
import type { BossFall, Run } from '../sim/runState';
import { STEPS_PER_SECOND } from '../sim/time';
import type { World } from '../sim/world';
import type { EnemyBody } from './enemyBody';
import { hitSparks } from './enemyHits';
import { SHADOW } from './fightMarks';
import { lookMaker, ringOf } from './looks';
import { markColour, type MarkLook } from './marks';
import type { Moment } from './moment';
import { scarMachine } from './scarWatch';
import { roomYOf, viewDirection } from './space';
import type { HotLooks } from './tone';
import { Wreck, type WreckSite } from './wreck';
import { clearSpot } from './wreckSpots';

/**
 * A boss's end (plan, Phase 7). Light breaks out along its seams and spreads,
 * a chain of bursts runs across it and flings off its plates and limbs, and
 * the last one takes what is left. Its wreck cools, goes dark, and lies there
 * until you leave the room. All of it goes by how many steps ago it was
 * destroyed, so it is the same at any frame rate and holds still when paused.
 */

/** A body to take apart, where it stood, and how to give it back. */
export interface Fallen extends Point {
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

/** The first burst, as a share of the fall, and how much sooner each comes after the one before. */
const FIRST_AT = 0.07;
const QUICKENS = 0.8;
/** How long a burst's light lasts, and the last one's, in seconds. */
const BURN = 0.3;
const LAST_BURN = 0.55;
/** How much of a burst's light is left with the flashes off. It comes and goes slowly, too. */
const CALM = 0.3;
const CALM_TIME = 2;
/** How long the seams take to go out after the last burst, and the metal to go dark. */
const COOLING = 0.9;

const at = new Vector3();
const UP = new Vector3(0, 1, 0);

interface Falling {
  readonly fall: BossFall;
  /** The room it is in. Not by its arena: a change of setting builds that again. */
  readonly run: Run | null;
  readonly room: string;
  /** What comes apart: one body, or both of a pair. */
  readonly halves: readonly Half[];
  readonly radius: number;
  /** How polished its armour was, and its paint. */
  readonly gloss: number;
  readonly paint: string;
  /** The simulation's step, and how old the fall was, when last drawn. */
  tick: number;
  age: number;
  /** How far a scripted scene has shown it ahead of the simulation, which stands still meanwhile, in seconds. */
  ahead: number;
}

interface Half {
  readonly fallen: Fallen;
  readonly site: WreckSite;
  readonly wreck: Wreck;
  /** The bursts that have thrown their sparks. */
  thrown: number;
}

/** When each burst comes, as a share of the fall. */
export function burstTimes({ bursts, lastAt }: Tuning['fall']): number[] {
  const count = Math.max(1, Math.round(bursts));
  return Array.from({ length: count }, (_, i) =>
    i === count - 1 ? lastAt : FIRST_AT + (lastAt - 0.1 - FIRST_AT) * (i / (count - 1)) ** QUICKENS,
  );
}

/** Which room of a run the mech is in. */
const roomOf = ({ run }: World): string => (run ? `${run.sector} ${run.roomId}` : '');

export class BossFalls {
  readonly root = new Group();
  private now: Falling | null = null;
  /** What was drawn before `renew`, to go on from. */
  private was: Falling | null = null;
  private readonly looks = burstLooks();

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
    const staged = ((moment.staging?.fallen ?? 0) * tuning.run.bossFallMs) / 1000;
    now.ahead = Math.max(now.ahead, staged - played);
    const seconds = played + now.ahead;
    for (const half of now.halves) {
      half.wreck.pose(seconds);
      this.paint(half, now.gloss, seconds, tuning);
      this.burn(half, now, seconds, looks, moment);
    }
  }

  /** What it shows, for the tests, or null with no fall and no wreck. */
  report(): FallReport | null {
    if (!this.now) return null;
    const { halves, age, ahead } = this.now;
    const seconds = age / STEPS_PER_SECOND + ahead;
    const all = halves.flatMap(({ wreck, site }) =>
      wreck.pieces.map(({ burst }) => site.times[burst]),
    );
    return {
      share: Math.min(1, seconds / Math.max(...halves.map(({ wreck }) => wreck.settled))),
      pieces: all.length,
      loose: all.filter((time) => time <= seconds).length,
    };
  }

  /** Takes it all away, and gives the body back whole. */
  clear(): void {
    if (!this.now) return;
    for (const { wreck, fallen } of this.now.halves) {
      wreck.mend();
      for (const skin of fallen.body.skins) {
        skin.seams = skin.offline = 0;
        skin.lights = 1;
      }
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
    moment: Moment,
    was: Falling | null,
  ): void {
    const { world } = moment;
    const def = world.content.enemies.get(fall.enemyId);
    if (bodies.length === 0 || !def) return;
    const { radius, model } = def;
    this.now = {
      fall,
      run: world.run,
      room: roomOf(world),
      halves: bodies.map((fallen, i) =>
        this.halve(fallen, fall, 1 / bodies.length, radius, moment, was?.halves[i]),
      ),
      radius,
      gloss: model.gloss,
      paint: model.tint,
      tick: was?.tick ?? world.tick,
      age: was?.age ?? fall.age,
      ahead: was?.ahead ?? 0,
    };
  }

  /** Breaks one body into its share of the pieces, going on from what was drawn of it before. */
  private halve(
    fallen: Fallen,
    fall: BossFall,
    part: number,
    radius: number,
    moment: Moment,
    was?: Half,
  ): Half {
    const { world, tuning, space, mesh } = moment;
    const { fall: look } = tuning;
    const { x, y, unit, body } = fallen;
    const seconds = tuning.run.bossFallMs / 1000;
    const times = burstTimes(look).map((share) => share * seconds);
    const last = times[times.length - 1];
    const site: WreckSite = {
      x,
      y,
      radius,
      space,
      look: { ...look, pieces: Math.round(look.pieces * part) },
      unit,
      seed: 1 + Math.round(Math.abs(x) + Math.abs(y) * 31),
      times,
      sunk: (time) => Math.min(1, last > 0 ? time / last : 1),
      // Off the parts, which lie round the one that the simulation says fell.
      clear: (spot, reach) => clearSpot(spot, reach, fall, radius, world),
    };
    const wreck = new Wreck(body, site, mesh.shadow !== false);
    for (const { mesh: piece } of wreck.pieces) this.root.add(piece);
    return { fallen, site, wreck, thrown: was?.thrown ?? 0 };
  }

  /** Lights its seams, more and more until the last burst, and then lets it go dark. */
  private paint(
    { fallen, site }: Half,
    gloss: number,
    seconds: number,
    { fall: look }: Tuning,
  ): void {
    const last = site.times[site.times.length - 1];
    const heat = last > 0 ? Math.min(1, seconds / last) : 1;
    const cooled = Math.min(1, Math.max(0, seconds - last) / COOLING);
    // With the flashes off they are dimmer, too. They swell once and die once, and never flash.
    const bright = look.seamLight * (0.5 + 0.5 * look.flash);
    for (const skin of fallen.body.skins) {
      skin.uncut();
      skin.flash = skin.struck = 0;
      skin.setSeamColour(look.seamColor, bright * (1 - cooled) ** 2);
      skin.seams = cooled < 1 ? heat : 0;
      skin.glow = heat * (1 - cooled);
      skin.offline = look.dark * cooled;
      skin.lights = 1 - cooled;
      // Burnt metal does not shine: a polished one would be black on a dark floor.
      skin.setGloss(gloss * (1 - cooled));
    }
  }

  private burn(
    half: Half,
    { radius, paint }: Falling,
    seconds: number,
    looks: HotLooks,
    moment: Moment,
  ): void {
    const { marks, tuning, space, dt } = moment;
    const { fall: look, sparks } = tuning;
    const { site, wreck } = half;
    const { times } = site;
    marks.onFloor(site.x, site.y, radius * 2.4 * Math.min(1, 0.6 + seconds), SHADOW);
    times.forEach((time, i) => {
      const since = seconds - time;
      if (since < 0) return;
      const last = i === times.length - 1;
      const spot = wreck.bursts[i];
      if (i >= half.thrown) {
        half.thrown = i + 1;
        if (last) scarMachine(moment, site.x, site.y, radius, paint, true);
        // One long past, as when a tab comes back, throws nothing.
        if (dt > 0 && since < BURN) {
          const count = sparks.death * (last ? 2.5 : 1);
          marks.throw(spot, { ...hitSparks(sparks, UP), count, spread: 1 });
        }
      }
      const burn = last ? LAST_BURN : BURN;
      const share = since / burn;
      const soft = since / (burn * CALM_TIME);
      const strength = Math.max(
        share < 1 ? look.flash * (1 - share) ** 2 : 0,
        soft < 1 ? CALM * Math.sin(Math.PI * soft) ** 2 : 0,
      );
      if (strength <= 0) return;
      const size = radius * (last ? look.lastSize : look.burstSize);
      // Nearer the camera, which moves it nowhere on the screen, so that the floor never cuts it.
      const { x, y, z } = moment.staging?.ahead ?? viewDirection(space);
      at.set(x, y, z).multiplyScalar(-size).add(spot);
      const { halo, heart, ring } = this.looks(tuning);
      marks.inAir(at, size * (0.6 + 0.5 * Math.min(1, share)), halo, strength);
      marks.inAir(at, size * (last ? 0.25 : 0.3), heart, strength);
      marks.light(spot.x, roomYOf(space, spot.z), size * 4, looks.pool, strength);
      if (!last || share >= 1) return;
      const reach = radius * (1 + 3 * Math.sqrt(share));
      marks.onPlane(site.x, site.y, reach, ringOf(ring, 3, reach), (1 - share) ** 2 * look.flash);
    });
  }
}

/** What a burst is drawn in. None of it is near white: only your hitbox is. */
const burstLooks = (): ((tuning: Tuning) => Record<'halo' | 'heart' | 'ring', MarkLook>) =>
  lookMaker(
    ({ fall, sparks }) => fall.seamColor + sparks.hotColor,
    ({ fall, sparks }) => ({
      halo: { colour: markColour(fall.seamColor, 1), alpha: 0.8, soft: 1, light: 1 },
      heart: { colour: markColour(sparks.hotColor, 1.1), alpha: 0.9, soft: 1, light: 0.6 },
      ring: { colour: markColour(fall.seamColor, 1.2), alpha: 0.9, light: 0.4 },
    }),
  );
