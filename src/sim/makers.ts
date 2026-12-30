import type { BulletStore } from './bulletStore';

/** Whose bullets they are (plan, Phase 7): the enemy type that fired each, kept for the summary. */

/** Makes the bullets spawned from now on belong to this enemy type, or with null to nobody. */
export function setMaker(store: BulletStore, id: string | null): void {
  if (id === null) {
    store.maker = -1;
    return;
  }
  const place = store.makerIds.indexOf(id);
  store.maker = place >= 0 ? place : store.makerIds.push(id) - 1;
}

/** The enemy type that fired bullet i, or null: stress mode's, and anything of yours. */
export const makerOf = (store: BulletStore, i: number): string | null =>
  store.origin[i] < 0 ? null : store.makerIds[store.origin[i]];
