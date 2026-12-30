import { isPhantom, type BulletStore } from './bullets';
import type { World } from './world';

/** Missiles that go for enemy bullets, as a rack's decoys do: they turn to the nearest real one. eat.ts takes it out. */
export function steerHunters({ playerBullets: yours, enemyBullets: theirs, tuning }: World): void {
  const { huntReach } = tuning.together;
  for (let i = 0; i < yours.count; i++) {
    if (yours.seeks[i] >= 0) continue;
    const prey = nearestBullet(theirs, yours.x[i], yours.y[i], huntReach);
    if (prey < 0) continue;
    const { vx, vy } = yours;
    const [fromX, fromY] = [vx[i], vy[i]];
    // Where it will be by the time the missile is there, near enough.
    const gap = Math.hypot(theirs.x[prey] - yours.x[i], theirs.y[prey] - yours.y[i]);
    const steps = Math.min(20, gap / Math.max(1, Math.hypot(fromX, fromY)));
    const dx = theirs.x[prey] + theirs.vx[prey] * steps - yours.x[i];
    const dy = theirs.y[prey] + theirs.vy[prey] * steps - yours.y[i];
    const off = Math.atan2(fromX * dy - fromY * dx, fromX * dx + fromY * dy);
    const turn = Math.min(yours.homing[i], Math.max(-yours.homing[i], off));
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    vx[i] = fromX * cos - fromY * sin;
    vy[i] = fromX * sin + fromY * cos;
  }
}

/** The enemy bullet nearest a point that is really there, or -1 with none within reach. */
export function nearestBullet(store: BulletStore, x: number, y: number, reach: number): number {
  let nearest = -1;
  let best = reach * reach;
  for (let i = 0; i < store.count; i++) {
    const dx = store.x[i] - x;
    const dy = store.y[i] - y;
    const squared = dx * dx + dy * dy;
    if (squared >= best || isPhantom(store, i)) continue;
    best = squared;
    nearest = i;
  }
  return nearest;
}
