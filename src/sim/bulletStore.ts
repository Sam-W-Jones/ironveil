import type { PatternDef } from '../data/schemas';
import { HIT_MEMORY } from './limits';
import { STEPS_PER_SECOND } from './time';

/**
 * Bullets (architecture rule 4): one typed array per property, so thousands
 * can move each step without making garbage. Live bullets fill indexes 0 to
 * count - 1; removing one moves the last into its place, so the order changes.
 *
 * Bullets pass through each other. One is removed the moment it reaches into
 * a wall or a cover block, from whichever side it comes (handover: walls and
 * cover stop bullets from both sides). A bullet with a range is removed
 * once it has flown that far, and one with a life once that is over. A
 * piercing bullet passes through enemies, and remembers each one it hits so
 * it never hits one twice. A homing one turns toward the nearest target. A
 * hollow one passes through walls and cover too, until it is out of the room.
 *
 * A phantom (see phantoms.ts) is kept among the real bullets, but hits
 * nothing and is stopped by nothing but the outer walls.
 *
 * A bullet may burst where it ends: endBullet, in bulletEnds.ts, notes the
 * place, and fireBursts, in bursts.ts, fires its burst there.
 */
const COLUMNS = [
  'x',
  'y',
  'prevX',
  'prevY',
  'vx',
  'vy',
  'radius',
  'damage',
  'hard',
  'range',
  'pierce',
  'hits',
  'homing',
  'life',
  'burst',
  'burstOnHit',
  'piercesShields',
  'hollow',
  'phantom',
  'origin',
  'graze',
  'bounces',
  'returns',
  'hang',
  'eats',
  'wander',
  'curl',
  'burns',
  'lock',
  'orbit',
  'centre',
  'phase',
  'round',
] as const;
type Column = (typeof COLUMNS)[number];

export type BulletStore = {
  /** How many bullets are alive. */
  count: number;
  readonly capacity: number;
} & {
  /**
   * The ids of the enemies each bullet has hit: bullet i's are at
   * i × HIT_MEMORY onward, `hits[i]` of them.
   */
  readonly hitIds: Int32Array;
  /** How fast its bullets are fired, as a share of the speed their patterns give. */
  pace: number;
  /** Where the bursts' patterns are looked up, by id: the content's. */
  readonly patterns: ReadonlyMap<string, PatternDef>;
  /** The ids of the bursts any bullet has had. A bullet's `burst` is a place in this list. */
  readonly burstIds: string[];
  /** Bullets that have ended and not burst yet. */
  readonly ends: BulletEnds;
  /** The enemy types that fired bullets here, by id. A bullet's `origin` is a place in this list. */
  readonly makerIds: string[];
  /** Whose bullets are being fired now, as a place in makerIds, or -1 for nobody: see setMaker. */
  maker: number;
} & {
  /**
   * x and y: the centre now. prevX and prevY: where the last step started,
   * so the game can draw between steps. vx and vy: velocity in pixels per
   * step. radius: in pixels. damage: armour pips or health it removes on a
   * hit. hard: how many times its own damage it does, that being counted in
   * already, for what bursts from it. range: how much farther it may fly, in pixels, Infinity for no
   * limit. pierce: how many more enemies it may pass through. hits: how many
   * enemies it has hit. homing: how far it can turn in a step, in radians.
   * life: how many more steps it lasts, Infinity for no limit. burst: its
   * place in burstIds, or -1. burstOnHit, piercesShields and hollow: 1 for
   * yes. phantom: 0 for a real bullet, and for a phantom one its age in
   * steps: 1 in the step it is fired, 2 in the next, and so on, however
   * slowly it flies. origin: the place in makerIds of the type that fired
   * it, or -1: it stays when the bullet is gone, for what last hit you.
   * graze: for a near miss (see graze.ts), 0 for none yet, the step after
   * the one it last came near, or -1 once it has counted. bounces: how many
   * more times it springs off what stops it. returns: the range it turns
   * round with, or 0 for one that does not, or has. hang: how many more steps
   * it takes to slow to rest, or 0 for one that does not, or has. eats: how
   * many more enemy bullets it takes out. wander: how many more steps it
   * drifts along a curve before it homes, and curl: how far it turns in each,
   * in radians. burns: what each hit after the first on an enemy still burning
   * adds to its damage: see burn.ts. lock: 0, or one more than the id of the
   * enemy it homes on whatever is nearer, while that enemy lives. orbit,
   * centre, phase and round: for a shot that circles you, see orbits.ts. orbit
   * is 0 for one that does not.
   */
  readonly [C in Column]: Float64Array;
};

/** Bullets waiting to burst: where each ended, which way it was heading, and its place in burstIds. */
export interface BulletEnds {
  count: number;
  readonly x: Float64Array;
  readonly y: Float64Array;
  readonly heading: Float64Array;
  readonly burst: Int32Array;
  /** Whose each was, as a bullet's `origin`. */
  readonly origin: Int32Array;
  /** How many times its own damage its burst does, as a bullet's `hard`. */
  readonly hard: Float64Array;
}

/** `patterns` is where bursts are looked up. A store that has none never bursts anything. */
export function createBulletStore(
  capacity: number,
  patterns: ReadonlyMap<string, PatternDef> = new Map(),
): BulletStore {
  const store: Record<string, unknown> = {
    count: 0,
    capacity,
    hitIds: new Int32Array(capacity * HIT_MEMORY),
    pace: 1,
    patterns,
    burstIds: [],
    makerIds: [],
    maker: -1,
    ends: {
      count: 0,
      x: new Float64Array(capacity),
      y: new Float64Array(capacity),
      heading: new Float64Array(capacity),
      burst: new Int32Array(capacity),
      origin: new Int32Array(capacity),
      hard: new Float64Array(capacity),
    } satisfies BulletEnds,
  };
  for (const column of COLUMNS) store[column] = new Float64Array(capacity);
  return store as BulletStore;
}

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
  /** Whether it turns round once, where its range ends or something stops it. */
  readonly returns?: boolean;
  /** How many steps it takes to slow to rest, and then wait. It never slows when left out. */
  readonly hang?: number;
  /** How many enemy bullets it takes out on its way. */
  readonly eats?: number;
  /** How many steps it drifts, turning `curl` radians in each, before its homing takes hold. */
  readonly wander?: number;
  readonly curl?: number;
  /** What it adds to its damage for each hit before it on an enemy still burning. */
  readonly burns?: number;
  /** The id of the enemy it homes on, in place of the nearest. */
  readonly lock?: number;
}

/** A plain bullet: 1 damage, no range, no piercing. */
export const PLAIN_BULLET: BulletTraits = { damage: 1, range: Infinity, pierce: 0 };

/**
 * Adds a bullet at (x, y) heading at `angle` radians (0 is right, a quarter
 * turn is down) at `speed` px/s, times the store's pace. It first moves in the
 * next step. It is the last in the store. Returns false, adding nothing, when
 * the store is full of real bullets: a phantom makes way for one.
 */
export function spawnBullet(
  store: BulletStore,
  x: number,
  y: number,
  angle: number,
  speed: number,
  radius: number,
  traits: BulletTraits = PLAIN_BULLET,
): boolean {
  if (store.count >= store.capacity && !dropPhantom(store)) return false;
  const i = store.count;
  store.count += 1;
  const perStep = (speed * store.pace) / STEPS_PER_SECOND;
  store.x[i] = x;
  store.y[i] = y;
  store.prevX[i] = x;
  store.prevY[i] = y;
  store.vx[i] = Math.cos(angle) * perStep;
  store.vy[i] = Math.sin(angle) * perStep;
  store.radius[i] = radius;
  store.damage[i] = traits.damage;
  store.hard[i] = traits.hard ?? 1;
  store.range[i] = traits.range;
  store.pierce[i] = Math.min(traits.pierce, HIT_MEMORY - 1);
  store.hits[i] = 0;
  store.homing[i] = traits.homing ?? 0;
  store.life[i] = traits.life ?? Infinity;
  store.burst[i] = traits.burst === undefined ? -1 : burstPlace(store, traits.burst);
  store.burstOnHit[i] = traits.burstOnHit ? 1 : 0;
  store.piercesShields[i] = traits.piercesShields ? 1 : 0;
  store.hollow[i] = traits.hollow ? 1 : 0;
  store.phantom[i] = 0;
  store.origin[i] = store.maker;
  store.graze[i] = 0;
  store.bounces[i] = traits.bounces ?? 0;
  store.returns[i] = traits.returns ? traits.range : 0;
  store.hang[i] = traits.hang ?? 0;
  store.eats[i] = traits.eats ?? 0;
  store.wander[i] = traits.wander ?? 0;
  store.curl[i] = traits.curl ?? 0;
  store.burns[i] = traits.burns ?? 0;
  store.lock[i] = traits.lock === undefined ? 0 : traits.lock + 1;
  store.orbit[i] = 0;
  return true;
}

/**
 * How much of bullet i still shows, from 1 down to 0, as its range or its life
 * runs out. A resting one has only its life to go by, so that counts in steps.
 */
export function fadeOf(store: BulletStore, i: number, px: number, steps: number): number {
  const { range, life } = store;
  const far = range[i] < px ? range[i] / px : 1;
  const late = life[i] < steps ? life[i] / steps : 1;
  return Math.max(0, Math.min(far, late));
}

/**
 * Adds a phantom of bullet i at (x, y), moving by (vx, vy) a step. It is like
 * the bullet in every other way, but does no harm and never bursts. When the
 * store is full, it is left out.
 */
export function addPhantom(
  store: BulletStore,
  i: number,
  x: number,
  y: number,
  vx: number,
  vy: number,
): void {
  if (store.count >= store.capacity) return;
  const at = store.count;
  store.count += 1;
  for (const column of COLUMNS) store[column][at] = store[column][i];
  store.x[at] = store.prevX[at] = x;
  store.y[at] = store.prevY[at] = y;
  store.vx[at] = vx;
  store.vy[at] = vy;
  store.damage[at] = 0;
  store.hits[at] = 0;
  store.burst[at] = -1;
  store.phantom[at] = 1;
  store.graze[at] = 0;
  store.eats[at] = 0;
  store.burns[at] = 0;
}

/** Whether bullet i is a phantom. */
export const isPhantom = (store: BulletStore, i: number): boolean => store.phantom[i] > 0;

/** Takes one phantom out, to make room for a real bullet. Returns false if there is none. */
function dropPhantom(store: BulletStore): boolean {
  for (let i = store.count - 1; i >= 0; i--) {
    if (!isPhantom(store, i)) continue;
    removeBullet(store, i);
    return true;
  }
  return false;
}

/** A burst's place in burstIds, which grows by one entry the first time each is used. */
function burstPlace({ burstIds }: BulletStore, id: string): number {
  const place = burstIds.indexOf(id);
  return place >= 0 ? place : burstIds.push(id) - 1;
}

/** Removes bullet i by moving the last bullet into its place. */
export function removeBullet(store: BulletStore, i: number): void {
  store.count -= 1;
  const last = store.count;
  if (i === last) return;
  for (const column of COLUMNS) {
    const values = store[column];
    values[i] = values[last];
  }
  const { hitIds } = store;
  hitIds.copyWithin(i * HIT_MEMORY, last * HIT_MEMORY, last * HIT_MEMORY + store.hits[i]);
}

/** Every bullet vanishes, and so do the bursts still to come. */
export function clearStore(store: BulletStore): void {
  store.count = 0;
  store.ends.count = 0;
}
