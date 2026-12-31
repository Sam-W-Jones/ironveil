import { Vector3 } from 'three';
import type { Tuning } from '../config/tuning';
import { hitSparks } from './enemyHits';
import { SHADOW } from './fightMarks';
import { lookMaker, ringOf } from './looks';
import { markColour, type MarkLook } from './marks';
import type { Moment } from './moment';
import { scarMachine } from './scarWatch';
import { roomYOf, viewDirection } from './space';
import type { HotLooks } from './tone';
import type { Wreck, WreckSite } from './wreck';

/** The bursts that take a boss apart: when each comes, its light, and its sparks. */

/** The first burst, as a share of the fall, and how much sooner each comes after the one before. */
const FIRST_AT = 0.07;
const QUICKENS = 0.8;
/** How long a burst's light lasts, and the last one's, in seconds. */
const BURN = 0.3;
const LAST_BURN = 0.55;
/** How much of a burst's light is left with the flashes off. It comes and goes slowly, too. */
const CALM = 0.3;
const CALM_TIME = 2;
/** How much of its size a burst is drawn nearer to a scene's camera, against the whole of it to the game's own. */
const CLOSE = 0.3;
const at = new Vector3();
const UP = new Vector3(0, 1, 0);

/** When each burst comes, as a share of the fall. */
export function burstTimes({ bursts, lastAt }: Tuning['fall']): number[] {
  const count = Math.max(1, Math.round(bursts));
  return Array.from({ length: count }, (_, i) =>
    i === count - 1 ? lastAt : FIRST_AT + (lastAt - 0.1 - FIRST_AT) * (i / (count - 1)) ** QUICKENS,
  );
}

export class FallBursts {
  private readonly looks = burstLooks();

  /**
   * Draws a wreck's bursts `seconds` into its fall, of which `thrown` have
   * thrown their sparks. Returns how many have now.
   */
  draw(
    { bursts }: Wreck,
    site: WreckSite,
    paint: string,
    thrown: number,
    seconds: number,
    looks: HotLooks,
    moment: Moment,
  ): number {
    const { marks, tuning, space, dt } = moment;
    const { fall: look, sparks } = tuning;
    const { times, radius } = site;
    marks.onFloor(site.x, site.y, radius * 2.4 * Math.min(1, 0.6 + seconds), SHADOW);
    times.forEach((time, i) => {
      const since = seconds - time;
      if (since < 0) return;
      const last = i === times.length - 1;
      const spot = bursts[i];
      if (i >= thrown) {
        thrown = i + 1;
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
      // A scene's camera is so close that it would fill its picture.
      const { x, y, z } = moment.staging?.ahead ?? viewDirection(space);
      const nearer = moment.staging ? size * CLOSE : size;
      at.set(x, y, z).multiplyScalar(-nearer).add(spot);
      const { halo, heart, ring } = this.looks(tuning);
      marks.inAir(at, size * (0.6 + 0.5 * Math.min(1, share)), halo, strength);
      marks.inAir(at, size * (last ? 0.25 : 0.3), heart, strength);
      marks.light(spot.x, roomYOf(space, spot.z), size * 4, looks.pool, strength);
      if (!last || share >= 1) return;
      const reach = radius * (1 + 3 * Math.sqrt(share));
      marks.onPlane(site.x, site.y, reach, ringOf(ring, 3, reach), (1 - share) ** 2 * look.flash);
    });
    return thrown;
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
