import { isHome } from '../../data/sceneContent';
import type { LookDef, SceneDef, ShotDef } from '../../data/sceneSchemas';
import { turnBetween } from '../footwork';
import type { Blocking } from './blocking';
import type { Place } from './sceneRoom';
import { createPathPoint, PATH_NUMBERS, sample } from './track';
import { goneOf, homeOf } from './ways';

const RADIANS = Math.PI / 180;
/** The picture's width against its height, as the game is shown. */
const WIDE = 16 / 9;
/** What is kept clear beyond each of the two, in model units. */
const ROOM = 7;
/** One further off than this is let go out of the picture, or the boss would be small in it. */
const FAR = 70;
/** How much less of a face one side may show and still do, of the 2 there are from full on to the back of it. */
const ALIKE = 0.5;

/**
 * A scene's shots for the way it is blocked, and for your legs. One that waits
 * for a boss looks as much farther on as that comes farther. One that takes in
 * another beside the boss has to be made for where the two of them are, as any
 * other shot: at the middle between the boss, where the shot leaves it, and
 * the other's place, turned to the line between them, and from the side that
 * shows more of the boss's face.
 */
export function shotsFor(scene: SceneDef, place: Place, tried: Blocking): readonly ShotDef[] {
  const sign = tried.mirrored ? -1 : 1;
  const shots = scene.shots.map((shot) =>
    isHome(shot) ? shot : onMech(tried.other ? changed(shot, shot.or) : shot, place),
  );
  return shots.map((shot, i) => {
    if (isHome(shot)) return shot;
    if (!shot.beside) return shot.who === 'mech' ? shot : onto(shot, tried.onward);
    const { from, to, beside } = shot;
    const path = scene.cast.boss?.path ?? [];
    const left = sample(path, PATH_NUMBERS, shots[i + 1]?.at ?? 1, createPathPoint());
    const boss = { ahead: goneOf(tried, left.ahead), side: left.side * sign };
    const other = homeOf(place, tried, beside);
    const across = { ahead: other.ahead - boss.ahead, side: other.side - boss.side };
    const apart = Math.hypot(across.ahead, across.side);
    const gap = Math.min(FAR, apart);
    const half = apart > 0 ? gap / apart / 2 : 0;
    const turn = (Math.atan2(across.side, across.ahead) / RADIANS) * sign;
    // The way the boss faces as the shot leaves it, by the scene's own forward.
    const off = turnBetween(tried.forward, place.yaw) * sign * (1 - left.along);
    const facing = (round: number): number => Math.cos((turn + round - left.turn) * RADIANS - off);
    // Where either does, the way the scene is mirrored says which.
    const hand = facing(from.round) > facing(-from.round) - ALIKE ? 1 : -1;
    const made = (look: LookDef): LookDef => {
      const [x, y, z] = look.look;
      // Every shot of this showing stands so much further round.
      const round = (look.round + hand * sign * tried.round) * RADIANS;
      const [sin, cos] = [Math.sin(round), Math.cos(round)];
      const tall = Math.tan((look.lens / 2) * RADIANS);
      // Far enough off for the nearer of the two to be in the picture.
      const edge = (Math.abs(sin) * gap) / 2 + ROOM;
      const far = edge / (tall * WIDE) + (Math.abs(cos) * gap) / 2;
      return {
        ...look,
        look: [
          x + (boss.side + across.side * half) * sign,
          y,
          z + boss.ahead + across.ahead * half,
        ],
        round: turn + hand * look.round,
        frame: Math.max(look.frame, 2 * far * tall),
      };
    };
    return { ...shot, from: made(from), to: made({ ...from, ...to }) };
  });
}

type Shot = Exclude<ShotDef, { home: true }>;

/** A shot as it is for a mech on these legs, or with these arms: on more than two, it is seen from far enough off for both. */
function onMech(shot: Shot, { stance, long }: Place): Shot {
  const onLegs = stance === 'plain' ? undefined : shot[stance];
  return changed(shot, onLegs ?? (long ? shot.long : undefined));
}

/** A shot with what is another way put over it. */
function changed(shot: Shot, other: Shot['or']): Shot {
  if (!other) return shot;
  return { ...shot, from: { ...shot.from, ...other.from }, to: { ...shot.to, ...other.to } };
}

/** A shot of a boss that comes to rest `onward` beyond its place: where it does not go along, it would look at an empty one, or stand in the way. */
function onto(shot: Shot, onward: number): Shot {
  const more = onward * (1 - shot.follow);
  if (more === 0) return shot;
  const { from, to } = shot;
  const moved = ([x, y, z]: LookDef['look']): LookDef['look'] => [x, y, z + more];
  return {
    ...shot,
    from: { ...from, look: moved(from.look) },
    ...(to && { to: { ...to, ...(to.look && { look: moved(to.look) }) } }),
  };
}
