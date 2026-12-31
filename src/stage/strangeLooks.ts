import { Color } from 'three';
import type { Tuning } from '../config/tuning';
import type { Point } from '../data/schemas';
import { lookMaker, ringOf } from './looks';
import { markColour, type MarkLook } from './marks';
import type { Moment } from './moment';

/** What the strange parts of Phase 12 are drawn in: your bullets' colour, and the dark in the middle of a point that draws things in. */
export interface StrangeLooks {
  readonly edge: MarkLook;
  /** Hot enough to glow: the head of something quick. */
  readonly bright: MarkLook;
  /** A soft fill, faint. */
  readonly fill: MarkLook;
  /** A long streak, which fades at both sides. */
  readonly streak: MarkLook;
  /** Light thrown on the floor: for `marks.light`. */
  readonly light: MarkLook;
  readonly dark: MarkLook;
}

export const strangeLooks = (): ((tuning: Tuning) => StrangeLooks) =>
  lookMaker(
    ({ bullets, strangeLook }) => `${bullets.playerColor} ${strangeLook.sinkDark}`,
    ({ bullets: { playerColor: colour }, strangeLook }) => ({
      edge: { colour: markColour(colour, 1.5), alpha: 0.9, light: 0.6 },
      bright: { colour: markColour(colour, 3), alpha: 1, soft: 1, light: 0.9 },
      fill: { colour: markColour(colour, 0.7), alpha: 1, soft: 0.5, light: 0.9 },
      streak: { colour: markColour(colour, 1.6), alpha: 1, soft: 1, light: 1, band: true },
      light: { colour: markColour(colour, 1.1), alpha: 1, soft: 1 },
      dark: { colour: markColour('#000408'), alpha: strangeLook.sinkDark, soft: 0.35 },
    }),
  );

const white = new Color('#ffffff');
const tint = new Color();

/** White with this much of your bullets' colour in it, to tint something of yours. The next call changes it. */
export const yours = ({ bullets }: Tuning, share: number): Color =>
  tint.set(bullets.playerColor).lerp(white, 1 - share);

/** The most of your shots that are given a tail. */
export const TAILS = 60;

/** A tail behind one of your shots, bent as it turns `to` a point: it came from the side the point is not on. */
export function tailOf(
  i: number,
  { world, marks, alpha }: Moment,
  { streak }: StrangeLooks,
  to: Point,
): void {
  const { playerBullets: store } = world;
  const x = store.prevX[i] + (store.x[i] - store.prevX[i]) * alpha;
  const y = store.prevY[i] + (store.y[i] - store.prevY[i]) * alpha;
  const back = Math.atan2(store.vy[i], store.vx[i]) + Math.PI;
  const off = Math.atan2(to.y - y, to.x - x) - back - Math.PI;
  marks.band(x, y, back, 18, 4, streak, 0.8);
  const midX = x + Math.cos(back) * 16;
  const midY = y + Math.sin(back) * 16;
  marks.band(midX, midY, back - Math.sin(off) * 0.5, 18, 3, streak, 0.5);
}

/** A ring that opens once and is gone. */
interface Ring {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  age: number;
}

/** Rings that open where something happened: a blow landed, places changed, a point let go. */
export class Bursts {
  private readonly rings: Ring[] = [];

  add(x: number, y: number, radius: number): void {
    this.rings.push({ x, y, radius, age: 0 });
  }

  draw({ marks, tuning, dt }: Moment, { edge, light, fill }: StrangeLooks): void {
    const lasts = Math.max(0.01, tuning.strangeLook.burstMs / 1000);
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const ring = this.rings[i];
      const share = ring.age / lasts;
      if (share >= 1) {
        this.rings.splice(i, 1);
        continue;
      }
      const { x, y, radius } = ring;
      const reach = radius * (1 - (1 - share) ** 3);
      marks.onPlane(x, y, reach, ringOf(edge, 2 + 7 * (1 - share), reach), 1 - share);
      marks.onPlane(x, y, reach, fill, 0.35 * (1 - share) ** 2);
      marks.light(x, y, radius * 1.4, light, 1 - share);
      ring.age += dt;
    }
  }
}

/** Tells when a count of the tally has gone up since it was last asked. The first time it only learns it. */
export class Watch {
  private seen: number | null = null;

  rose(count: number): boolean {
    const rose = this.seen !== null && count > this.seen;
    this.seen = count;
    return rose;
  }
}
