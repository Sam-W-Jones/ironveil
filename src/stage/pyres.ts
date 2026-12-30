import { Vector3 } from 'three';
import { burstShare, type Burst } from './effects';
import { lookMaker, ringOf } from './looks';
import { markColour, type MarkLook } from './marks';
import type { Moment } from './moment';
import type { EnemyBody } from './enemyBody';
import { place } from './space';
import type { HotLooks } from './tone';

const at = new Vector3();

/** An enemy burning away where it died. */
interface Pyre extends Burst {
  readonly body: EnemyBody;
  /** Which bodies it can be swapped with, once it is gone. */
  readonly key: string;
  /** Room pixels for one unit of its model. */
  readonly unit: number;
}

/** The end of an ordinary enemy: it burns away from the ground up, inside a ring that grows from its edge. */
export class Pyres {
  private readonly burning: Pyre[] = [];
  private readonly ring = deathRing();

  /** `putAway` takes back each body once it has burnt. */
  constructor(private readonly putAway: (body: EnemyBody, key: string) => void) {}

  /** Those burning now, for the test hook. */
  get all(): readonly Burst[] {
    return this.burning;
  }

  light(pyre: Pyre): void {
    pyre.body.castShadow(false);
    this.burning.push(pyre);
  }

  /** Burns each down a little more, and takes away those that are gone. */
  draw({ world, tuning, marks, space, alpha }: Moment, looks: HotLooks): void {
    const { husk: look } = tuning;
    const ring = this.ring(tuning);
    for (let i = this.burning.length - 1; i >= 0; i--) {
      const { body, key, unit, x, y, radius: edge, born } = this.burning[i];
      const share = burstShare(this.burning[i], world.tick - 1 + alpha, look.deathMs);
      // One from later than now is from another run.
      if (share >= 1 || world.tick < born) {
        this.putAway(body, key);
        this.burning.splice(i, 1);
        continue;
      }
      for (const skin of body.skins) {
        skin.cut(share * body.tall * unit, 'above');
        skin.struck = 0;
        // With the flashes off it only burns.
        skin.flash = look.hitFlashMs > 0 ? 0.8 * (1 - share) ** 3 : 0;
      }
      const radius = edge * (1 + (look.deathScale - 1) * Math.sqrt(share));
      marks.onPlane(x, y, radius, ringOf(ring, look.deathWidth, radius), 1 - share);
      place(at, space, x, y, space.plane);
      marks.inAir(at, edge * 2.4 * (1 - share * 0.5), looks.flame, (1 - share) ** 2 * 0.8);
      marks.light(x, y, edge * 5, looks.pool, 1 - share);
    }
  }

  /** Puts them all out at once. */
  clear(): void {
    for (const { body, key } of this.burning) this.putAway(body, key);
    this.burning.length = 0;
  }
}

const deathRing = (): ((tuning: Moment['tuning']) => MarkLook) =>
  lookMaker(
    ({ husk }) => husk.hitColor,
    ({ husk }) => ({ colour: markColour(husk.hitColor, 1.3), alpha: 0.9, light: 0.4 }),
  );
