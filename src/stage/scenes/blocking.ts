import type { SceneDef } from '../../data/sceneSchemas';
import { isHome } from '../../data/sceneContent';
import { shotsFor } from './besideShot';
import type { Place } from './sceneRoom';
import { bodiesBut, hidden, midway, type Offset } from './sight';
import { createPathPoint, PATH_NUMBERS, sample } from './track';
import {
  asideOf,
  beforeOf,
  bodyOf,
  goneOf,
  homeOf,
  leadOf,
  roomOf,
  wayAt,
  wayFaults,
  wayOf,
} from './ways';

export type { Place };

/**
 * Where a scene stands in a room, for one showing of it: the way it runs,
 * which side is which, and how far the camera has gone round. It is chosen
 * among a few tries, so that nothing goes through a crate and no crate
 * stands before the camera. Pure: the same numbers in give the same showing.
 */
export interface Blocking {
  /** Whether left and right are swapped. */
  readonly mirrored: boolean;
  /** The way the scene's forward points, about the vertical, as a model's own turn. */
  readonly forward: number;
  /** Added to where every shot stands, in degrees. */
  readonly round: number;
  /** What one of the scene's way ahead is, in model units: all of the way to the wall for a scene that goes by one, and for any other 1, or less where a boss has no room to come from so far. */
  readonly reach: number;
  /** How far beyond its own place a boss without that room comes, to have some way to go, in model units. */
  readonly onward: number;
  /** For a scene that goes by a wall: how far to the left of straight behind its place it meets that, in model units, however it is mirrored. */
  readonly aside: number;
  /** For one that stands across a door until it cuts to its own place: the way it runs until then. */
  readonly before: Before | null;
  /** Whether it is seen the other way, in the shots that have one. */
  readonly other: boolean;
  /** Whether there is a hand to plant on the floor: not if both have a blade or a shield. */
  readonly plants: boolean;
  /** How long this showing takes, against the scene's usual. */
  readonly pace: number;
}

/** The way a scene runs until a cut in it. */
export interface Before extends Pick<Blocking, 'forward' | 'reach' | 'aside'> {
  /** When that is, as a share of the scene. */
  readonly until: number;
}

/** How many ways a scene is tried before the best of them is taken. */
const TRIES = 40;
/** How much farther round the camera may go with each try that fails, in degrees. */
const WIDER = 2;
/** What each degree of that counts for with a boss, against a fault of a whole shot: a crate at the edge is better than another picture. */
const STRAY = 0.05;
/** What each block that has to be left out counts for: the room is best shown as it is. */
const LEFT_OUT = 1;
/** At how many moments of a shot it is looked at whether something is in its way. */
const LOOKS = 24;
/** How high up the other one in a shot has to be seen from. */
const CHEST = 4;

const point = createPathPoint();

/** `left` counts the blocks of cover a showing would have to leave out of its picture: one that need not is better. */
export function blockingOf(
  scene: SceneDef,
  place: Place,
  random: () => number,
  left: (tried: Blocking) => number = () => 0,
): Blocking {
  const pace = 1 + (random() * 2 - 1) * scene.vary.pace;
  const free = freeHand(scene, place);
  const plants = !(place.full?.left && place.full.right);
  const first = random() < 0.5;
  const two = scene.shots.some((shot) => !isHome(shot) && shot.or);
  const before = beforeOf(scene, place);
  const other = two && random() < 0.5;
  let best: Blocking | null = null;
  let least = Infinity;
  // From the wall behind it if it can, and now and then from one beside it.
  const swapped = random() >= 0.65;
  for (let i = 0; i < TRIES; i++) {
    const swing = random() * 2 - 1;
    const round = (random() * 2 - 1) * (scene.vary.round + i * WIDER);
    // The hand that works is the one with no gun in it. Where that says nothing, either will do.
    const mirrored = free === null ? scene.vary.mirror && first !== i % 2 > 0 : free !== scene.hand;
    const way = wayOf(scene, place, { mirrored, swing, nth: Math.floor(i / 8), swapped });
    const { forward } = way;
    const room = roomOf(scene, place, way);
    const seen = other !== (two && Math.floor(i / 2) % 2 > 0);
    const tried = { mirrored, forward, round, ...room, before, other: seen, plants, pace };
    const strayed = Math.max(0, Math.abs(round) - scene.vary.round);
    let cost = faults(scene, place, tried) + way.worse;
    if (leadOf(scene) === 'boss') cost += STRAY * strayed;
    if (cost < least) cost += LEFT_OUT * left(tried);
    if (cost < least) [best, least] = [tried, cost];
    if (cost === 0) break;
  }
  const none = { round: 0, reach: 1, onward: 0, aside: 0, before: null, other, plants };
  return best ?? { mirrored: false, forward: place.yaw, ...none, pace };
}

/** The hand that is freer to do the scene's work, or null if either will do, or the scene does not care. An empty one is best, and one with a gun can still be planted. */
function freeHand({ hand }: SceneDef, { holds, full }: Place): 'left' | 'right' | null {
  const load = (side: 'left' | 'right'): number =>
    Number(holds[side]) + Number(full?.[side] ?? false);
  const [left, right] = [load('left'), load('right')];
  if (!hand || left === right) return null;
  return left > right ? 'right' : 'left';
}

/** How badly a showing fits the room: 0 is well. */
export function faults(scene: SceneDef, place: Place, tried: Blocking): number {
  let sum = wayFaults(scene, place, tried);
  const sign = tried.mirrored ? -1 : 1;
  const shots = shotsFor(scene, place, tried);
  shots.forEach((shot, i) => {
    if (isHome(shot)) return;
    const way = wayAt(tried, shot.at);
    const long = (shots[i + 1]?.at ?? 1) - shot.at;
    const path = scene.cast[shot.who]?.path ?? [];
    const home = homeOf(place, way, shot.who);
    const others = bodiesBut(place, scene, shot.who, shot.beside);
    // A boss may come up to a camera that waits for it. Your mech is let: that is what some landings do.
    const wide = shot.who === 'mech' ? 0 : bodyOf(place, shot.who);
    for (let k = 0; k <= LOOKS; k++) {
      const share = k / LOOKS;
      const { ahead, side, up, joined } = sample(path, PATH_NUMBERS, shot.at + long * share, point);
      const feet = {
        ahead: goneOf(way, ahead) - home.ahead * joined,
        side: side + asideOf(way, ahead) - sign * home.side * joined,
        up,
      };
      const look = midway(shot.from, shot.to, share);
      const fault = (at: Offset, of = 0): number =>
        hidden(place, way, home, look, shot.follow, at, others, of);
      sum += fault(feet, wide) / LOOKS;
      if (shot.beside) {
        const other = homeOf(place, way, shot.beside);
        const [ahead, side] = [other.ahead - home.ahead, other.side - home.side];
        sum += (0.5 * fault({ ahead, side: side * sign, up: CHEST })) / LOOKS;
        // Nor may a crate fill the picture between the two of them.
        const [across, , along] = look.look;
        sum += (0.5 * fault({ ahead: along, side: across, up: CHEST })) / LOOKS;
      }
    }
  });
  return sum;
}
