import type { Content } from '../data/content';
import { createBackGear, createGear } from '../sim/gear';
import { isMade, madeOf, upgradedId } from '../sim/madeParts';
import type { RunSnapshot } from '../sim/snapshot';
import { createWeapon, type Gun } from '../sim/weapon';

/**
 * Runs that were saved before something changed in the parts, and can still be
 * taken up. A run is vouched for by the fingerprint of its content, which
 * changes with any of it, and by RUN_VERSION, which changes with the shape of
 * its state. Where all that has changed is known, and can be put right here, its
 * fingerprint goes in the list, and RUN_VERSION stays.
 */

/** The content of the game from before arms stopped charging while held (1 Jan 2027). Its rooms, enemies and sectors are as they were. */
const BEFORE_THE_PRESS = 'f2b2dc20';

/** Whether a run saved with this content can be brought up to what the game is now. */
export const isOlder = (content: string): boolean => content === BEFORE_THE_PRESS;

type Loose = Record<string, unknown>;

/** A saved run as the game would save it now: with no charge in any arm, and the nearest part for each that is no longer made. */
export function broughtUp(state: RunSnapshot, { parts }: Pick<Content, 'parts'>): RunSnapshot {
  const now = withParts(state, (id) => stillMade(id, parts)) as RunSnapshot;
  const { weapon, gear, backs } = now.player;
  weapon.held = false;
  fitted(gear, createGear());
  for (const back of Object.values(backs)) fitted(back.gear, createBackGear());
  const fresh = createWeapon().guns;
  for (const [slot, gun] of Object.entries(weapon.guns) as [keyof typeof fresh, Gun][]) {
    fitted(gun, fresh[slot]);
    fitted(gun.sweep, fresh[slot].sweep);
    fitted(gun.pile, fresh[slot].pile);
    fitted(gun.hook, fresh[slot].hook);
  }
  return now;
}

/** Gives an object the fields of another that it lacks, and takes away those the other has not. */
function fitted(old: object, fresh: object): void {
  const [to, from] = [old as Loose, fresh as Loose];
  for (const key of Object.keys(to)) if (!(key in from)) delete to[key];
  for (const key of Object.keys(from)) if (!(key in to)) to[key] = from[key];
}

/** The part itself if there still is one, or else the one without its modifier. */
function stillMade(id: string, parts: Content['parts']): string {
  if (!isMade({ id }) || parts.has(id)) return id;
  const { plain, upgrade } = madeOf(id);
  if (!parts.has(plain)) return id;
  const without = upgrade === undefined ? plain : upgradedId(plain, upgrade);
  return parts.has(without) ? without : plain;
}

/** A copy with every text in it gone over, wherever it is: a part is named in many places of a run. */
function withParts(value: unknown, name: (id: string) => string): unknown {
  if (typeof value === 'string') return name(value);
  if (Array.isArray(value)) return value.map((each) => withParts(each, name));
  if (typeof value !== 'object' || value === null) return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, inner]) => [name(key), withParts(inner, name)]),
  );
}
