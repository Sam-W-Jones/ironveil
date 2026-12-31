import type { Double } from '../sim/doubles';
import { ringOf } from './looks';
import type { Moment } from './moment';
import type { StrangeLooks } from './strangeLooks';

/** The signs on your own mech across the room, for a back part that changes you over with it: see src/sim/relief.ts. */

const spotOf = ({ x, y, prevX, prevY }: Double, alpha: number) => ({
  x: prevX + (x - prevX) * alpha,
  y: prevY + (y - prevY) * alpha,
});

/** Corners round it while Q would change you over, as round an enemy you could change places with. */
export function drawReady(double: Double, { marks, stats, alpha }: Moment, looks: StrangeLooks) {
  const { x, y } = spotOf(double, alpha);
  const radius = stats.player.bodyRadius + 16;
  for (let i = 0; i < 4; i++) {
    const angle = Math.PI / 4 + (i * Math.PI) / 2;
    marks.arc(x, y, angle, 0.34, radius, ringOf(looks.edge, 3, radius), 0.8);
  }
}

/** Two plates of light that go round it while it stands in for you. They close as its time runs out. */
export function drawCover(double: Double, moment: Moment, { edge, fill, light }: StrangeLooks) {
  const { world, marks, stats, alpha, time } = moment;
  const { left } = world.player.strange.cover;
  if (left <= 0) return;
  const { x, y } = spotOf(double, alpha);
  const share = Math.min(1, left / 60);
  const radius = stats.player.bodyRadius + 24;
  for (const turn of [0, Math.PI]) {
    const angle = time * 2.6 + turn;
    marks.arc(x, y, angle, 0.35 + 0.85 * share, radius, ringOf(edge, 6, radius), 1);
  }
  marks.onPlane(x, y, radius, fill, 0.35);
  marks.light(x, y, radius * 2.4, light, 0.5 + 0.4 * share);
}
