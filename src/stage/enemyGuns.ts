import { Vector3 } from 'three';
import { placeOutlet } from '../models/part';
import type { Enemy } from '../sim/enemies';
import type { EnemyBody } from './enemyBody';
import { closed } from './footwork';
import type { Moment } from './moment';
import type { HotLooks } from './tone';

const at = new Vector3();
const way = new Vector3();

/** What one enemy's guns do for show: they kick back and flash with each volley, in turns. */
export class EnemyGuns {
  /** Volleys shown so far. */
  volleys = 0;
  /** The volleys of its pattern it had fired, and the steps since its last attack, when last seen. */
  private fired: number;
  private idle: number;
  /** How far back they are, and the seconds left of their flash. */
  private back = 0;
  private flash = 0;

  constructor({ emitter, idle }: Enemy) {
    this.fired = emitter.fired;
    this.idle = idle;
  }

  /** Notices each volley, and kicks the gun back for it. */
  shoot(enemy: Enemy, body: EnemyBody, { tuning, dt }: Moment): void {
    const { fired } = enemy.emitter;
    // Its last volley ends the attack, which starts the count of idle steps again.
    const ended = enemy.idle < this.idle && enemy.attack === null;
    const shot = fired > 0 && (fired !== this.fired || ended);
    this.fired = fired;
    this.idle = enemy.idle;
    if (shot && dt > 0) {
      this.volleys += 1;
      this.back = tuning.telegraph.kick;
      this.flash = tuning.sparks.muzzleMs / 1000;
    }
    this.back *= 1 - closed(dt, tuning.walk.kickMs / 1000);
    body.kick(this.back);
  }

  /** The flash, and the flames of a charge: once the body stands where it is drawn now. */
  burn(enemy: Enemy, body: EnemyBody, unit: number, looks: HotLooks, moment: Moment): void {
    const { tuning, marks, dt, time } = moment;
    const muzzles = this.flash > 0 ? body.muzzles(this.volleys) : [];
    if (muzzles.length > 0) {
      const share = this.flash / (tuning.sparks.muzzleMs / 1000);
      const size = tuning.sparks.muzzlePx * 0.8;
      for (const muzzle of muzzles) {
        placeOutlet(muzzle, at, way);
        marks.jet(at, way, size, size * 0.42, looks.flame, share * 0.8);
        marks.inAir(at, size * 0.2, looks.core, share * 0.8);
      }
      marks.light(enemy.x, enemy.y, tuning.light.flashRadius * 0.7, looks.pool, share * 0.7);
    }
    this.flash = Math.max(0, this.flash - dt);
    if (!enemy.charge) return;
    const flicker = 0.85 + 0.15 * Math.sin(time * 90);
    for (const nozzle of body.nozzles) {
      placeOutlet(nozzle, at, way);
      const width = nozzle.size * unit * 2.2;
      marks.jet(at, way, tuning.sparks.flamePx * 1.3 * flicker, width, looks.flame, 0.9);
    }
    marks.light(enemy.x, enemy.y, enemy.def.radius * 3, looks.pool, 0.8);
  }
}
