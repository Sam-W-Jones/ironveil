import type { BulletStore } from './bulletStore';

/** Whose bullets they are: the enemy type that fired each, for the summary, or the slot of your arm that did, for what goes by its hits. */

/** Makes the bullets spawned from now on belong to this enemy type or arm, or with null to nobody. */
export function setMaker(store: BulletStore, id: string | null): void {
  if (id === null) {
    store.maker = -1;
    return;
  }
  const place = store.makerIds.indexOf(id);
  store.maker = place >= 0 ? place : store.makerIds.push(id) - 1;
}

/** The enemy type or the arm that fired bullet i, or null when nobody is known to have: stress mode's, and what your parts fire by themselves. */
export const makerOf = (store: BulletStore, i: number): string | null =>
  store.origin[i] < 0 ? null : store.makerIds[store.origin[i]];
