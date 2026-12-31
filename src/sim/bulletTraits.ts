/** What a bullet does besides fly: see spawnBullet. */
export interface BulletTraits {
  readonly damage: number;
  /** How many times its own damage `damage` is, so that what bursts from it is as much harder. 1 when left out. */
  readonly hard?: number;
  /** How far it flies before it is gone, in pixels. Infinity for no limit. */
  readonly range: number;
  /** How many enemies it passes through before one stops it. */
  readonly pierce: number;
  /** How far it can turn toward the nearest target in a step, in radians. Straight on when left out. */
  readonly homing?: number;
  /** How many steps it lasts. No limit when left out. */
  readonly life?: number;
  /** The id of the pattern it fires where its life or range ends. */
  readonly burst?: string;
  /** Whether it bursts on the first thing it strikes too. */
  readonly burstOnHit?: boolean;
  /** Whether plates and wardens' shields do nothing against it. */
  readonly piercesShields?: boolean;
  /** Whether it passes through walls and cover. */
  readonly hollow?: boolean;
  /** How many times it springs off what would stop it. */
  readonly bounces?: number;
  /** Whether it turns round once, where its range ends or something stops it, or only if it has `missed`. */
  readonly returns?: boolean | 'missed';
  /** How many steps it takes to slow to rest, and then wait. It never slows when left out. */
  readonly hang?: number;
  /** How many enemy bullets it takes out on its way. */
  readonly eats?: number;
  /** How many steps it drifts, turning `curl` radians in each, before its homing takes hold. */
  readonly wander?: number;
  readonly curl?: number;
  /** What it adds to its damage for each hit before it on an enemy still burning. */
  readonly burns?: number;
  /** Which target a homing one follows, by id, for as long as that is there. The nearest when left out. */
  readonly seeks?: number;
}

/** A plain bullet: 1 damage, no range, no piercing. */
export const PLAIN_BULLET: BulletTraits = { damage: 1, range: Infinity, pierce: 0 };
