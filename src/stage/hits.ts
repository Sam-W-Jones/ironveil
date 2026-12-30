import type { BulletStore } from '../sim/bullets';
import type { Enemy } from '../sim/enemies';
import { stepsIn } from '../sim/time';
import { flashStrength } from './effects';

/**
 * When a hit lights what it lands on, and which side it came from. Like the
 * sums in effects.ts, all of it counts simulation steps.
 */

/** The flashes of one body: its hits, thinned out so that steady fire cannot keep it lit. */
export class HitFlash {
  /** The step the last flash began in. */
  private began = Number.NEGATIVE_INFINITY;

  /**
   * How strong the flash is in step `tick`, from 0 to 1, for a body last hit
   * `since` steps ago. A hit within `gapMs` of the last flash starts none.
   */
  strength(since: number | null, tick: number, flashMs: number, gapMs: number): number {
    const hit = since === null ? Number.NEGATIVE_INFINITY : tick - since;
    // The same hit again is not a new one, even with no gap.
    if (hit > this.began && hit - this.began >= stepsIn(gapMs)) this.began = hit;
    return flashStrength(tick - this.began, flashMs);
  }
}

/** Where your bullets were when last drawn: they are gone by the time their hits show. */
export class ShotWatch {
  private readonly seen = {
    count: 0,
    x: new Float64Array(0),
    y: new Float64Array(0),
    vx: new Float64Array(0),
    vy: new Float64Array(0),
  };

  /** Remembers where every bullet is. Call it once a frame, when that frame's hits have been shown. */
  note({ capacity, count, x, y, vx, vy }: BulletStore): void {
    const { seen } = this;
    if (seen.x.length !== capacity) {
      for (const key of ['x', 'y', 'vx', 'vy'] as const) seen[key] = new Float64Array(capacity);
    }
    seen.count = count;
    seen.x.set(x.subarray(0, count));
    seen.y.set(y.subarray(0, count));
    seen.vx.set(vx.subarray(0, count));
    seen.vy.set(vy.subarray(0, count));
  }

  /**
   * The way from an enemy to where the shot that hit it in one of the last
   * `steps` steps met it, in radians: of the bullets that were heading into
   * it, the first to arrive. What was not a bullet, or was fired and landed
   * between two frames, came from `from`: where you stand.
   */
  wayTo(
    { x, y, def }: Pick<Enemy, 'x' | 'y' | 'def'>,
    steps: number,
    from: { readonly x: number; readonly y: number },
  ): number {
    const { seen } = this;
    let soonest = steps + 1;
    let way = Math.atan2(from.y - y, from.x - x);
    for (let i = 0; i < seen.count; i++) {
      const [dx, dy, vx, vy] = [seen.x[i] - x, seen.y[i] - y, seen.vx[i], seen.vy[i]];
      const speed = vx * vx + vy * vy;
      const toward = -(dx * vx + dy * vy);
      if (speed === 0 || toward <= 0) continue;
      const root = toward * toward - speed * (dx * dx + dy * dy - def.radius * def.radius);
      if (root < 0) continue;
      const met = Math.max(0, (toward - Math.sqrt(root)) / speed);
      if (met >= soonest) continue;
      soonest = met;
      way = Math.atan2(dy + vy * met, dx + vx * met);
    }
    return way;
  }
}
