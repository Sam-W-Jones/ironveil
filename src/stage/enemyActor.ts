import { Group, Vector3 } from 'three';
import { placeOutlet } from '../models/part';
import { isActive, warmupMsOf, type Enemy } from '../sim/enemies';
import { stepsIn } from '../sim/time';
import { burstShare, DeathWatch, flashStrength, warningRadius, type Burst } from './effects';
import { bodyKey, makeBody, type EnemyBody, type Standing } from './enemyBody';
import { SHADOW } from './fightMarks';
import { closed } from './footwork';
import { lookMaker, ringOf } from './looks';
import { markColour, type MarkLook } from './marks';
import type { Moment } from './moment';
import { depthOf, place, yawOf } from './space';
import type { SparkBurst } from './sparks';
import { Telegraphs } from './telegraphs';
import { hotLooks } from './tone';

const at = new Vector3();
const way = new Vector3();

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
  /** The simulation's step when it was last seen. */
  tick: number;
  /** The volleys of its pattern it had fired, and the steps since its last attack, when last seen. */
  fired: number;
  idle: number;
  /** Volleys shown so far, so that its guns take turns. */
  volleys: number;
  /** How far back its guns are, and the seconds left of their flash. */
  kick: number;
  muzzle: number;
  /** The radius of its spawn warning, or null once it is whole. */
  ring: number | null;
}

/** An enemy burning away where it died. */
interface Wreck extends Burst {
  readonly shown: Shown;
}

/**
 * The enemies on the stage, and what their bodies tell you:
 *
 * - a new one is printed from the ground up while it warms up, inside a ring
 *   on the floor that closes onto it, so you can see when it will start to act;
 * - one about to attack sinks onto its legs, and its hot parts light up;
 * - your hit turns it bright for a moment and strikes sparks. One its plate
 *   stops turns only the plate bright;
 * - one that dies burns away from the ground up, in a burst of sparks and a
 *   ring that grows from its edge.
 *
 * The lanes, lines and rings round them are in telegraphs.ts.
 */
export class EnemyActors {
  readonly root = new Group();
  readonly telegraphs = new Telegraphs();
  private readonly shown = new Map<Enemy, Shown>();
  private readonly spare = new Map<string, EnemyBody[]>();
  private readonly deaths = new DeathWatch();
  private readonly wrecks: Wreck[] = [];
  private shadow: boolean | null = null;
  private readonly looks = hotLooks();
  private readonly rings = ringLooks();

  /** The deaths now showing, for the test hook. */
  bursts(): readonly Burst[] {
    return this.wrecks;
  }

  /** What each enemy shows now, oldest first, for the tests. */
  report(): EnemyReport[] {
    return [...this.shown].map(([{ x, y }, { body, ring, volleys }]) => ({
      x,
      y,
      flash: body.skins[0]?.flash ?? 0,
      ring,
      volleys,
    }));
  }

  draw(moment: Moment): void {
    const { world, alpha } = moment;
    this.reshade(moment.mesh.shadow !== false);
    this.deaths.look(world.enemies, (enemy) => this.fall(enemy, moment));
    for (const [enemy, shown] of this.shown) {
      // One a room reset took away goes without a burst.
      if (world.enemies.includes(enemy)) continue;
      this.shown.delete(enemy);
      this.putAway(shown);
    }
    for (const enemy of world.enemies) {
      const shown = this.shown.get(enemy) ?? this.appear(enemy, moment);
      const x = enemy.prevX + (enemy.x - enemy.prevX) * alpha;
      const y = enemy.prevY + (enemy.y - enemy.prevY) * alpha;
      this.telegraphs.draw(enemy, x, y, moment);
      this.shoot(enemy, shown, moment);
      this.move(enemy, shown, x, y, moment);
      this.burn(enemy, shown, moment);
      this.paint(enemy, shown, moment);
    }
    this.burnWrecks(moment);
  }

  /** Shadows come and go with the quality, and each mesh is told of them once: so all are made again. */
  private reshade(shadow: boolean): void {
    if (shadow === this.shadow) return;
    this.shadow = shadow;
    for (const shown of this.shown.values()) this.putAway(shown);
    for (const { shown } of this.wrecks) this.putAway(shown);
    this.shown.clear();
    this.wrecks.length = 0;
    for (const bodies of this.spare.values()) for (const body of bodies) body.dispose();
    this.spare.clear();
  }

  private appear(enemy: Enemy, moment: Moment): Shown {
    const { world, mesh, tuning } = moment;
    const { def } = enemy;
    const key = bodyKey(def);
    const body = this.spare.get(key)?.pop() ?? makeBody(def, world.content, mesh);
    const unit = tuning.stage.modelScale * def.model.scale;
    for (const skin of body.skins) {
      skin.uncut();
      skin.flash = skin.glow = 0;
      skin.setTint(def.model.tint);
      skin.selected = enemy.trait ? tuning.telegraph.eliteLight : 0;
    }
    body.kick(0);
    body.land(standingOf(enemy, enemy.x, enemy.y, unit, moment));
    this.root.add(body.root);
    const { fired } = enemy.emitter;
    const guns = { fired, idle: enemy.idle, volleys: 0, kick: 0, muzzle: 0 };
    const shown: Shown = { body, key, unit, tick: world.tick, ...guns, ring: null };
    this.shown.set(enemy, shown);
    return shown;
  }

  private putAway({ body, key }: Shown): void {
    body.root.removeFromParent();
    const spare = this.spare.get(key) ?? [];
    spare.push(body);
    this.spare.set(key, spare);
  }

  private move(enemy: Enemy, shown: Shown, x: number, y: number, moment: Moment): void {
    const { tuning, dt, time, marks } = moment;
    const { body, unit } = shown;
    // Each keeps a time of its own, so that a group does not sway as one.
    body.pose(standingOf(enemy, x, y, unit, moment), time + enemy.id * 1.7, dt, tuning.walk);
    // The root's place is in model units, so its scale has to reach the place too.
    body.root.scale.setScalar(unit);
    body.root.position.multiplyScalar(unit);
    marks.onFloor(x, y, enemy.def.radius * 1.9, SHADOW);
  }

  /** Notices each volley, and kicks the gun back for it. */
  private shoot(enemy: Enemy, shown: Shown, { tuning, dt }: Moment): void {
    const { body } = shown;
    const { fired } = enemy.emitter;
    // Its last volley ends the attack, which starts the count of idle steps again.
    const ended = enemy.idle < shown.idle && enemy.attack === null;
    const shot = fired > 0 && (fired !== shown.fired || ended);
    shown.fired = fired;
    shown.idle = enemy.idle;
    if (shot && dt > 0) {
      shown.volleys += 1;
      shown.kick = tuning.telegraph.kick;
      shown.muzzle = tuning.sparks.muzzleMs / 1000;
    }
    shown.kick *= 1 - closed(dt, tuning.walk.kickMs / 1000);
    body.kick(shown.kick);
  }

  /** A gun's flash, and the flames of a charge: once the body stands where it is drawn now. */
  private burn(enemy: Enemy, shown: Shown, { tuning, marks, dt, time }: Moment): void {
    const { body } = shown;
    const looks = this.looks(tuning);
    const muzzle = body.muzzles[shown.volleys % Math.max(1, body.muzzles.length)];
    if (shown.muzzle > 0 && muzzle) {
      placeOutlet(muzzle, at, way);
      const share = shown.muzzle / (tuning.sparks.muzzleMs / 1000);
      const size = tuning.sparks.muzzlePx * 0.8;
      marks.jet(at, way, size, size * 0.42, looks.flame, share * 0.8);
      marks.inAir(at, size * 0.25, looks.core, share * 0.8);
      marks.light(enemy.x, enemy.y, tuning.light.flashRadius * 0.7, looks.pool, share * 0.7);
      shown.muzzle = Math.max(0, shown.muzzle - dt);
    }
    if (!enemy.charge) return;
    const flicker = 0.85 + 0.15 * Math.sin(time * 90);
    for (const nozzle of body.nozzles) {
      placeOutlet(nozzle, at, way);
      const width = nozzle.size * shown.unit * 2.2;
      marks.jet(at, way, tuning.sparks.flamePx * 1.3 * flicker, width, looks.flame, 0.9);
    }
    marks.light(enemy.x, enemy.y, enemy.def.radius * 3, looks.pool, 0.8);
  }

  private paint(enemy: Enemy, shown: Shown, moment: Moment): void {
    const { world, tuning, marks, space, dt } = moment;
    const { husk: look, enemies: settings, sparks } = tuning;
    const { body, unit } = shown;
    // A hit in any step since the last frame, however many frames a step is drawn in.
    const passed = world.tick - shown.tick;
    shown.tick = world.tick;
    const struck = enemy.sinceHit !== null && enemy.sinceHit < passed;
    const stopped = enemy.sincePlateHit !== null && enemy.sincePlateHit < passed;
    if ((struck || stopped) && dt > 0) {
      // What a plate stops strikes sparks off the plate, in front of it.
      const reach = struck ? 0 : enemy.def.radius;
      const [cos, sin] = [Math.cos(enemy.facing), Math.sin(enemy.facing)];
      place(at, space, enemy.x + cos * reach, enemy.y + sin * reach, space.plane);
      way.set(cos, 0.4, sin);
      marks.throw(at, this.hitSparks(sparks));
    }
    const flash = flashStrength(enemy.sinceHit, look.hitFlashMs) * 0.6;
    const { warning, pause, charge } = enemy;
    // Between two phases a boss flickers, and nothing hurts it.
    const flicker = pause > 0 ? 0.5 + 0.5 * Math.sin(moment.time * 38) : 0;
    const glow = Math.max(charge ? 1 : 0, warning?.share ?? 0, flicker);
    for (const skin of body.skins) {
      skin.setFlashColour(look.hitColor, 1.5);
      skin.flash = Math.max(flash, flicker * 0.35);
      skin.glow = Math.max(glow, skin.glow - dt * 4);
    }
    if (body.plate) {
      body.plate.flash = flashStrength(enemy.sincePlateHit, look.hitFlashMs * 1.5) * 0.7;
    }
    if (isActive(enemy, settings)) {
      for (const skin of body.skins) skin.uncut();
      body.castShadow(true);
      shown.ring = null;
      return;
    }
    body.castShadow(false);
    // Printed from the ground up, and whole at the moment it starts to act.
    const warm = enemy.age / Math.max(1, stepsIn(warmupMsOf(enemy, settings)));
    for (const skin of body.skins) skin.cut(warm * body.tall * unit, 'below');
    const { radius } = enemy.def;
    shown.ring = warningRadius(enemy.age, warmupMsOf(enemy, settings), radius, look.warningScale);
    const { spawn } = this.rings(tuning);
    marks.onFloor(enemy.x, enemy.y, shown.ring, ringOf(spawn, look.warningWidth, shown.ring));
  }

  /** Starts the burst where an enemy died, and leaves its body there to burn. */
  private fall(enemy: Enemy, { world, tuning, marks, space, time, dt }: Moment): void {
    const shown = this.shown.get(enemy) ?? null;
    if (!shown) return;
    this.shown.delete(enemy);
    shown.body.castShadow(false);
    const { x, y } = enemy;
    this.wrecks.push({ x, y, radius: enemy.def.radius, born: world.tick, shown });
    if (dt <= 0 && time <= 0) return;
    place(at, space, x, y, space.plane);
    const { sparks } = tuning;
    marks.throw(at, { ...this.hitSparks(sparks), count: sparks.death, along: UP, spread: 1 });
  }

  /** Burns down what is left of the dead, and takes away those that are gone. */
  private burnWrecks({ world, tuning, marks, space, alpha }: Moment): void {
    const { husk: look } = tuning;
    const looks = this.looks(tuning);
    const { death } = this.rings(tuning);
    for (let i = this.wrecks.length - 1; i >= 0; i--) {
      const wreck = this.wrecks[i];
      const share = burstShare(wreck, world.tick - 1 + alpha, look.deathMs);
      // One from later than now is from another run.
      if (share >= 1 || world.tick < wreck.born) {
        this.putAway(wreck.shown);
        this.wrecks.splice(i, 1);
        continue;
      }
      const { body, unit } = wreck.shown;
      for (const skin of body.skins) {
        skin.cut(share * body.tall * unit, 'above');
        skin.flash = 0.8 * (1 - share) ** 3;
      }
      const { x, y } = wreck;
      const radius = wreck.radius * (1 + (look.deathScale - 1) * Math.sqrt(share));
      marks.onPlane(x, y, radius, ringOf(death, look.deathWidth, radius), 1 - share);
      place(at, space, x, y, space.plane);
      marks.inAir(at, wreck.radius * 2.4 * (1 - share * 0.5), looks.flame, (1 - share) ** 2 * 0.8);
      marks.light(x, y, wreck.radius * 5, looks.pool, 1 - share);
    }
  }

  private hitSparks(look: Moment['tuning']['sparks']): SparkBurst {
    return {
      count: look.hit,
      along: way,
      spread: 0.7,
      speed: look.speed,
      life: look.lifeMs / 1000,
      width: look.size,
      colour: look.flashColor,
      strength: 2.4,
    };
  }

  dispose(): void {
    for (const { body } of this.shown.values()) body.dispose();
    for (const { shown } of this.wrecks) shown.body.dispose();
    for (const list of this.spare.values()) for (const body of list) body.dispose();
    this.shown.clear();
    this.wrecks.length = 0;
    this.spare.clear();
    this.root.removeFromParent();
  }
}

const UP = new Vector3(0, 1, 0);

/** Where an enemy shown at (x, y) stands and faces, in its model's units. */
function standingOf(enemy: Enemy, x: number, y: number, unit: number, { space }: Moment): Standing {
  const yaw = yawOf(space, enemy.facing);
  return {
    x: x / unit,
    z: depthOf(space, y) / unit,
    yaw,
    aim: yaw,
    rooted: enemy.def.move.kind === 'stand',
    crouch: enemy.pause > 0 ? 0.8 : (enemy.warning?.share ?? 0) * 0.7,
  };
}

/** The colours of the ring a new enemy appears in, and of the one a dead one leaves. */
const ringLooks = (): ((tuning: Moment['tuning']) => { spawn: MarkLook; death: MarkLook }) =>
  lookMaker(
    ({ husk }) => husk.warningColor + husk.hitColor,
    ({ husk }) => ({
      spawn: { colour: markColour(husk.warningColor, 1.3), alpha: 0.9, light: 0.4 },
      death: { colour: markColour(husk.hitColor, 1.3), alpha: 0.9, light: 0.4 },
    }),
  );
