import { burstPlace, removeBullet, type BulletStore } from './bulletStore';
import { HIT_MEMORY } from './limits';
import { setMaker } from './makers';

/** How a bullet comes to its end: what it hits, what it goes on through, and where it bursts. */

/** Whether bullet i has already hit the enemy with this id. */
export function hasHit(store: BulletStore, i: number, id: number): boolean {
  const start = i * HIT_MEMORY;
  const end = start + store.hits[i];
  for (let k = start; k < end; k++) if (store.hitIds[k] === id) return true;
  return false;
}

/**
 * Records that bullet i hit the enemy with this id. Returns whether it
 * passes through and flies on, using up one of its pierces; if not, the
 * caller removes it. One that bursts on what it hits does so here, once.
 */
export function passThrough(store: BulletStore, i: number, id: number): boolean {
  if (store.pierce[i] <= 0) return false;
  if (store.burstOnHit[i] === 1) {
    noteBurst(store, i);
    store.burst[i] = -1;
  }
  store.pierce[i] -= 1;
  store.hitIds[i * HIT_MEMORY + store.hits[i]] = id;
  store.hits[i] += 1;
  return true;
}

/**
 * Takes away bullet i, which has come to its own end: spent, or `struck`,
 * stopped by something. If it bursts then, the place is noted for
 * fireBursts. A bullet cleared away, as by a pulse, goes by removeBullet
 * instead and never bursts.
 */
export function endBullet(store: BulletStore, i: number, struck: boolean): void {
  if (!struck || store.burstOnHit[i] === 1) noteBurst(store, i);
  removeBullet(store, i);
}

/** Notes where bullet i is, for its burst to be fired there, if it has one. */
function noteBurst(store: BulletStore, i: number): void {
  const { ends } = store;
  if (store.burst[i] < 0 || ends.count >= store.capacity) return;
  const k = ends.count;
  ends.count += 1;
  ends.x[k] = store.x[i];
  ends.y[k] = store.y[i];
  ends.heading[k] = Math.atan2(store.vy[i], store.vx[i]);
  ends.burst[k] = store.burst[i];
  ends.origin[k] = store.origin[i];
  ends.hard[k] = store.hard[i];
}

/** Notes a place for a burst to be fired in the next step, as where a beam ends. `maker` is whose it is: see setMaker. */
export function noteEnd(
  store: BulletStore,
  end: {
    readonly x: number;
    readonly y: number;
    readonly heading: number;
    readonly burst: string;
    readonly maker: string;
    readonly hard: number;
  },
): void {
  const { ends } = store;
  if (ends.count >= store.capacity) return;
  const k = ends.count;
  ends.count += 1;
  ends.x[k] = end.x;
  ends.y[k] = end.y;
  ends.heading[k] = end.heading;
  ends.burst[k] = burstPlace(store, end.burst);
  setMaker(store, end.maker);
  ends.origin[k] = store.maker;
  ends.hard[k] = end.hard;
  setMaker(store, null);
}
