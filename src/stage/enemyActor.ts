import { Group, Vector3 } from 'three';
import { isActive, isElite, warmupMsOf, type Enemy } from '../sim/enemies';
import { isSecond } from '../sim/pair';
import type { BossFall } from '../sim/runState';
import { stepsIn } from '../sim/time';
import { BodyPool } from './bodyPool';
import { BossFalls, type Fallen, type FallReport } from './bossFall';
import { DeathWatch, warningRadius, type Burst } from './effects';
import { bodyKey, lightBody, paintBody, sizeBody, type EnemyBody } from './enemyBody';
import { EnemyGuns } from './enemyGuns';
import { EnemyHits, hitSparks } from './enemyHits';
import { SHADOW } from './fightMarks';
import { ShotWatch } from './hits';
import { lookMaker, ringOf } from './looks';
import { markColour, type MarkLook } from './marks';
import type { Moment } from './moment';
import { Pyres } from './pyres';
import { chargeEnded, scarMachine } from './scarWatch';
import { swellOf } from './signs';
import { place } from './space';
import { isPair, stagedStanding, stanceOf, standingAt, standingOf } from './stances';
import type { StagedEnemy } from './staging';
import { Telegraphs } from './telegraphs';
import { hotLooks } from './tone';

const at = new Vector3();
const UP = new Vector3(0, 1, 0);

/** What an enemy shows now, for the browser tests. */
export interface EnemyReport {
  readonly x: number;
  readonly y: number;
  /** How far a hit's flash covers it, from 0 to 1. */
  readonly flash: number;
  /** The radius of its spawn warning, or null once it is whole. */
  readonly ring: number | null;
  /** How many volleys its guns have flashed for. */
  readonly volleys: number;
}

/** One enemy as shown: its body, and what the last frame saw of it. */
interface Shown {
  readonly body: EnemyBody;
  /** Which bodies it can be swapped with, once it is gone. */
  readonly key: string;
  /** Room pixels for one unit of its model. */
  readonly unit: number;
  readonly guns: EnemyGuns;
  readonly hits: EnemyHits;
  /** The simulation's step when it was last seen. */
  tick: number;
  /** The radius of its spawn warning, or null once it is whole. */
  ring: number | null;
  /** Whether it was charging when last seen. */
  charging: boolean;
}

/**
 * The enemies on the stage, and what their bodies tell you:
 *
 * - a new one is printed from the ground up while it warms up, inside a ring
 *   on the floor that closes onto it, so you can see when it will start to act;
 * - one about to attack sinks onto its legs, and its hot parts light up;
 * - your hit strikes sparks where it lands, and lights the edges and the
 *   plates that face it: see enemyHits.ts;
 * - one that dies burns away from the ground up, in a burst of sparks and a
 *   ring that grows from its edge (pyres.ts). A boss comes apart instead
 *   (bossFall.ts).
 *
 * The lanes, lines and rings round them are in telegraphs.ts.
 */
export class EnemyActors {
  readonly root = new Group();
  readonly telegraphs = new Telegraphs();
  private readonly shown = new Map<Enemy, Shown>();
  private readonly pool = new BodyPool();
  private readonly deaths = new DeathWatch();
  private readonly shots = new ShotWatch();
  private readonly pyres = new Pyres((body, key) => this.pool.put({ body, key }));
  private readonly falls = new BossFalls();
  /** Those a scripted scene has brought in: they stand there whole while they warm up. */
  private readonly brought = new WeakSet<Enemy>();
  private shadow: boolean | null = null;
  private readonly looks = hotLooks();
  private readonly spawnRing = spawnRing();

  constructor() {
    this.root.add(this.falls.root);
  }

  /** The deaths now showing, for the test hook. */
  bursts(): readonly Burst[] {
    return this.pyres.all;
  }

  /** The boss coming apart, or the wreck of one, for the tests. */
  wreck(): FallReport | null {
    return this.falls.report();
  }

  /** What each enemy shows now, oldest first, for the tests. */
  report(): EnemyReport[] {
    return [...this.shown].map(([{ x, y }, { body, ring, guns }]) => ({
      x,
      y,
      flash: Math.max(body.skins[0]?.flash ?? 0, body.skins[0]?.struck ?? 0),
      ring,
      volleys: guns.volleys,
    }));
  }

  draw(moment: Moment): void {
    const { world, alpha } = moment;
    const looks = this.looks(moment.tuning);
    this.reshade(moment.mesh.shadow !== false);
    // First of all, so that a boss that falls does not burn like the rest.
    this.falls.draw(moment, looks, (fall) => this.claim(fall, moment));
    this.deaths.look(world.enemies, (enemy) => this.end(enemy, moment));
    for (const [enemy, shown] of this.shown) {
      // One a room reset took away goes without a burst.
      if (world.enemies.includes(enemy)) continue;
      this.shown.delete(enemy);
      this.pool.put(shown);
    }
    for (const enemy of world.enemies) {
      const shown = this.shown.get(enemy) ?? this.appear(enemy, moment);
      const staged = moment.staging?.enemy(enemy) ?? null;
      const x = staged?.x ?? enemy.prevX + (enemy.x - enemy.prevX) * alpha;
      const y = staged?.y ?? enemy.prevY + (enemy.y - enemy.prevY) * alpha;
      const { body, guns, unit } = shown;
      this.telegraphs.draw(enemy, x, y, moment);
      guns.shoot(enemy, body, moment);
      this.move(enemy, shown, x, y, staged, moment);
      if (shown.charging && !enemy.charge) chargeEnded(moment, enemy);
      shown.charging = enemy.charge !== null;
      guns.burn(enemy, body, unit, looks, moment);
      this.paint(enemy, shown, x, y, staged, moment);
    }
    this.pyres.draw(moment, looks);
    this.shots.note(world.playerBullets);
  }

  /** Shadows come and go with the quality, and each mesh is told of them once: so all are made again. */
  private reshade(shadow: boolean): void {
    if (shadow === this.shadow) return;
    this.shadow = shadow;
    for (const shown of this.shown.values()) this.pool.put(shown);
    this.shown.clear();
    this.pyres.clear();
    this.falls.renew();
    this.pool.clear();
  }

  /** The body of a boss that has just been destroyed, both of a pair, or another like it if it was never seen. */
  private claim({ enemyId, x, y, facing }: BossFall, moment: Moment): readonly Fallen[] {
    const { world, tuning } = moment;
    const def = world.content.enemies.get(enemyId);
    if (!def) return [];
    const unit = tuning.stage.modelScale * def.model.scale;
    const fallen: Fallen[] = [];
    for (const [enemy, { body, key }] of this.shown) {
      if (enemy.def.id !== enemyId || world.enemies.includes(enemy)) continue;
      this.shown.delete(enemy);
      const at = { x: enemy.x, y: enemy.y };
      fallen.push({ ...at, enemy, body, unit, giveBack: () => this.pool.put({ body, key }) });
    }
    if (fallen.length > 0) return fallen;
    const [body, key] = [this.pool.take(def, false, world.content, moment.mesh), bodyKey(def)];
    // It was in the last of its phases.
    const stance = def.phases.length;
    body.land({ ...standingAt(def, x, y, facing, unit, moment), stance });
    this.root.add(body.root);
    return [{ x, y, enemy: null, body, unit, giveBack: () => this.pool.put({ body, key }) }];
  }

  private appear(enemy: Enemy, moment: Moment): Shown {
    const { world, tuning } = moment;
    const { def } = enemy;
    const second = isSecond(enemy);
    const key = bodyKey(def, second);
    const body = this.pool.take(def, second, world.content, moment.mesh);
    const unit = tuning.stage.modelScale * def.model.scale;
    for (const skin of body.skins) {
      skin.uncut();
      skin.flash = skin.struck = skin.glow = 0;
      skin.selected = isElite(enemy) ? tuning.telegraph.eliteLight : 0;
    }
    body.kick(0);
    const stance = stanceOf(enemy);
    body.land(standingOf(enemy, enemy.x, enemy.y, unit, stance, moment));
    this.root.add(body.root);
    const [guns, hits] = [new EnemyGuns(enemy), new EnemyHits()];
    const shown: Shown = {
      body,
      key,
      unit,
      guns,
      hits,
      tick: world.tick,
      ring: null,
      charging: false,
    };
    this.shown.set(enemy, shown);
    return shown;
  }

  private move(
    enemy: Enemy,
    shown: Shown,
    x: number,
    y: number,
    staged: StagedEnemy | null,
    moment: Moment,
  ): void {
    const { tuning, dt, time, marks } = moment;
    const { body, unit } = shown;
    const stance = stanceOf(enemy);
    // Each keeps a time of its own, so that a group does not sway as one.
    const own = time + enemy.id * 1.7;
    const usual = standingOf(enemy, x, y, unit, stance, moment);
    body.pose(staged ? stagedStanding(usual, staged) : usual, own, dt, tuning.walk);
    sizeBody(body, unit);
    if (staged) body.lift(staged, unit);
    // One that is still being printed has nothing lit to hold it up, nor has one a scene has on its feet.
    if (!staged && isActive(enemy, tuning.enemies)) body.burn?.(moment, unit);
    if (body.shed && dt > 0) {
      at.copy(body.shed).multiplyScalar(unit);
      marks.throw(at, { ...hitSparks(tuning.sparks, UP), count: tuning.sparks.death, spread: 1 });
    }
    marks.onFloor(x, y, enemy.def.radius * 1.9, SHADOW, staged?.shown ?? 1);
  }

  private paint(
    enemy: Enemy,
    shown: Shown,
    x: number,
    y: number,
    staged: StagedEnemy | null,
    moment: Moment,
  ): void {
    const { world, tuning, marks, dt, time } = moment;
    const { husk: look, enemies: settings } = tuning;
    const { body, unit } = shown;
    const passed = world.tick - shown.tick;
    shown.tick = world.tick;
    shown.hits.show(enemy, body, passed, x, y, this.shots, moment);
    const { warning, charge } = enemy;
    const swell = swellOf(enemy, time, look.hitFlashMs > 0);
    // A pair have hardly a lamp between them, so what they wear on their shoulders swells too.
    const beat = isPair(enemy.def) ? swell : 0;
    paintBody(body, enemy.def, enemy.phase, time, beat, staged?.lights);
    const glow = Math.max(charge ? 1 : 0, warning?.share ?? 0, swell, staged?.glow ?? 0);
    for (const skin of body.skins) skin.glow = Math.max(glow, skin.glow - dt * 4);
    lightBody(body, staged, unit);
    // What has nothing of it there yet has no glowing edge either.
    body.root.visible = staged?.shown !== 0;
    if (staged) this.brought.add(enemy);
    const active = isActive(enemy, settings);
    // Printed from the ground up, and whole at the moment it starts to act.
    const warm = enemy.age / Math.max(1, stepsIn(warmupMsOf(enemy, settings)));
    const there = staged?.shown ?? (active || this.brought.has(enemy) ? 1 : warm);
    for (const skin of body.skins) {
      if (there >= 1) skin.uncut();
      else skin.cut(there * body.tall * unit, 'below');
    }
    body.castShadow(there >= 1);
    shown.ring = null;
    if (staged || active) return;
    const { radius } = enemy.def;
    shown.ring = warningRadius(enemy.age, warmupMsOf(enemy, settings), radius, look.warningScale);
    const spawn = this.spawnRing(tuning);
    marks.onFloor(enemy.x, enemy.y, shown.ring, ringOf(spawn, look.warningWidth, shown.ring));
  }

  /** Starts the burst where an enemy died, and leaves its body there to burn. */
  private end(enemy: Enemy, moment: Moment): void {
    const { world, tuning, marks, space, time, dt } = moment;
    const shown = this.shown.get(enemy);
    if (!shown) return;
    this.shown.delete(enemy);
    const { body, key, unit } = shown;
    const { x, y, def } = enemy;
    this.pyres.light({ x, y, radius: def.radius, born: world.tick, body, key, unit });
    scarMachine(moment, x, y, def.radius, def.model.tint, false);
    if (dt <= 0 && time <= 0) return;
    place(at, space, x, y, space.plane);
    const { sparks } = tuning;
    marks.throw(at, { ...hitSparks(sparks, UP), count: sparks.death, spread: 1 });
  }

  dispose(): void {
    for (const { body } of this.shown.values()) body.dispose();
    this.shown.clear();
    this.pyres.clear();
    this.falls.clear();
    this.pool.clear();
    this.root.removeFromParent();
  }
}

/** The colour of the ring a new enemy appears in. */
const spawnRing = (): ((tuning: Moment['tuning']) => MarkLook) =>
  lookMaker(
    ({ husk }) => husk.warningColor,
    ({ husk }) => ({ colour: markColour(husk.warningColor, 1.3), alpha: 0.9, light: 0.4 }),
  );
