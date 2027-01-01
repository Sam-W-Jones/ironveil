import type { SceneBook } from '../../data/sceneContent';
import { YOURS, type SceneDef, type SceneSound, type StanceKind } from '../../data/sceneSchemas';
import { FRAMES, type UnderId } from '../../models/frame';
import { ModelRandom } from '../../models/random';
import type { Content } from '../../data/content';
import type { EnemyDef, Rect } from '../../data/schemas';
import type { Build } from '../../sim/build';
import type { Enemy } from '../../sim/enemies';
import { isSecond } from '../../sim/pair';
import type { Arena } from '../../sim/arena';
import { doorZones } from '../../sim/doors';
import type { World } from '../../sim/world';
import type { Dust, Solid } from '../dust';
import { depthOf, yawOf, type Space } from '../space';
import { wearOf } from '../wear';
import { duskOf } from './airLight';
import { blockingOf, type Blocking } from './blocking';
import { shotsFor } from './besideShot';
import type { Home, Homes } from './cast';
import { leftOutOf, type Blocked } from './leftOut';
import type { Strung } from './lines';
import { clear, COVER_TOP, type Place } from './sceneRoom';
import { SceneRun } from './sceneRun';
import { fullOf, hasOneOf, heldBy, poseOfYours, swapped, type Held } from './yours';

/** What is asked of one showing. */
export interface SceneWish {
  readonly book: SceneBook;
  readonly scene: SceneDef;
  /** Which of its many ways it goes this time. */
  readonly seed: number;
  /** Only the end of it, for those who have seen it. */
  readonly brief?: boolean;
  /** For an end: whoever has just been destroyed, as they last were. They are no longer in the world. */
  readonly fell?: readonly Enemy[];
  /** With still pictures only. */
  readonly still?: boolean;
  /** Whether it follows straight on from the launch, by a cut: it does not come up out of the dark. */
  readonly joins?: boolean;
  /** Told of each sound as it comes, and of the scene's own blow as it lands, with how hard it is. */
  readonly heard?: (sound: SceneSound) => void;
  readonly struck?: (strength: number) => void;
}

/** Farther than any wall is, in model units. */
const FARTHEST = 400;

/** How one stands that is not on a pair of legs. */
const STANCE_ON: Readonly<Record<UnderId, StanceKind>> = {
  quad: 'four',
  six: 'six',
  tracks: 'tracks',
};

/** What kind of legs a mech has, as far as poses go. Those that fly stand on their feet in a scene, and are told apart by their knees. */
export function stanceOnLegs(build: Build, content: Content): StanceKind {
  const { body } = wearOf(build, content);
  if (body.under) return STANCE_ON[body.under];
  return FRAMES[body.legs].legs.shinStyle === 'reversed' ? 'reversed' : 'plain';
}

/** Whether its legs let a mech down on a cushion of their own jets, as a skirt of them does, rather than strike the floor. */
export const isCushioned = (build: Build, content: Content): boolean =>
  wearOf(build, content).body.jets === 'skirt';

/** Where everyone stands `alpha` of the way through the world's last step. A boss that has just been destroyed, one of `fell`, is where it fell. */
function homesOf(
  { player, enemies, run, content, tuning }: World,
  alpha: number,
  space: Space,
  fell: readonly Enemy[],
): Homes & { mech: Home } {
  const between = (from: number, to: number): number => from + (to - from) * alpha;
  const foe = (it: Enemy | undefined): Home | undefined =>
    it && {
      x: between(it.prevX, it.x),
      y: between(it.prevY, it.y),
      yaw: yawOf(space, it.facing),
      id: it.id,
      ...looks(it.def),
    };
  // One that is a mech holds itself as a mech does.
  const looks = ({ model, radius }: EnemyDef): Pick<Home, 'stance' | 'size' | 'wide'> => {
    const wide = radius / tuning.stage.modelScale;
    const build = 'mech' in model ? content.builds.get(model.mech) : undefined;
    const stance = build ? stanceOnLegs(build.slots, content) : 'plain';
    return { stance, size: model.scale, wide };
  };
  const living = enemies.filter(({ def }) => def.rank === 'boss');
  const bosses = living.length > 0 ? living : fell;
  const fallen = run?.fall && content.enemies.get(run.fall.enemyId);
  const boss =
    foe(bosses.find((it) => !isSecond(it))) ??
    (run?.fall && fallen
      ? { x: run.fall.x, y: run.fall.y, yaw: yawOf(space, run.fall.facing), ...looks(fallen) }
      : undefined);
  return {
    mech: {
      x: between(player.prevX, player.x),
      y: between(player.prevY, player.y),
      yaw: yawOf(space, player.aim),
      stance: stanceOnLegs(player.build, content),
      cushioned: isCushioned(player.build, content),
      ...{ size: 1, wide: 3.5 },
    },
    ...(boss && { boss }),
    ...(bosses.some(isSecond) && { second: foe(bosses.find(isSecond)) }),
  };
}

/** What stands in the way of dust: the walls, and the cover that the scene leaves where it is. */
const standing = ({ walls, cover }: Arena, space: Space, out: ReadonlySet<Rect>): Solid[] =>
  [...walls, ...cover.filter((block) => !out.has(block))].map(({ x, y, w, h }) => ({
    ...{ left: x, right: x + w },
    ...{ back: depthOf(space, y), front: depthOf(space, y + h) },
  }));

/** Begins a scene in the room the world has now, with everyone as they stand `alpha` of the way through its last step. */
export function beginScene(
  world: World,
  alpha: number,
  space: Space,
  dust: Dust,
  wish: SceneWish,
): SceneRun {
  const { player, tuning, content, arena } = world;
  const { book, scene, seed } = wish;
  const random = new ModelRandom(seed);
  const holds = heldBy(player.build, content);
  const { mech, ...others } = homesOf(world, alpha, space, wish.fell ?? []);
  const homes = { ...others, mech: { ...mech, holds } };
  // A landing is about your mech, and the rest about the boss.
  const mark = scene.kind !== 'landing' && homes.boss ? 'boss' : 'mech';
  const { x, y, yaw } = homes[mark] ?? homes.mech;
  const { stance } = homes.mech;
  const model = content.enemies.get(scene.boss ?? '')?.model;
  const twin = model && 'mech' in model ? content.builds.get(model.mech) : undefined;
  const place: Place = {
    ...{ space, x, y, yaw, stance, homes },
    unit: tuning.stage.modelScale,
    floor: arena.floor,
    cover: arena.cover,
    doors: doorZones(world),
    holds,
    full: fullOf(player.build, content),
    long: hasOneOf(book.long, player.build, content),
  };
  const theirs: Held = twin ? heldBy(twin.slots, content) : holds;
  const yours = poseOfYours(holds, theirs, stance);
  const show = (blocking: Blocking): Blocked => ({
    ...{ scene, space, homes, tuning, blocking, mark },
    poses: new Map(book.poses).set(YOURS, blocking.mirrored ? swapped(yours) : yours),
    shots: shotsFor(scene, place, blocking),
    cover: arena.cover.filter((block) => block !== arena.bench),
    brief: wish.brief ?? false,
    still: wish.still ?? false,
  });
  const blocking = blockingOf(
    scene,
    place,
    () => random.next(),
    (tried) => leftOutOf(show(tried)).blocks.size,
  );
  const sign = blocking.mirrored ? -1 : 1;
  const strung = (out: ReadonlySet<Rect>): Strung[] =>
    scene.cues.flatMap((cue) => {
      if (cue.kind !== 'line') return [];
      const yaw = blocking.forward + (sign * cue.way * Math.PI) / 180;
      // One that is strung higher than any cover goes over it, to the wall.
      const over = cue.high > COVER_TOP;
      const cover = over ? [] : place.cover.filter((block) => !out.has(block));
      return [{ cue, reach: clear({ ...place, cover }, yaw, FARTHEST, 0) }];
    });
  const heard = wish.heard ?? (() => undefined);
  const struck = wish.struck ?? (() => undefined);
  const joins = wish.joins ?? false;
  const shown = show(blocking);
  dust.solid = standing(arena, space, leftOutOf(shown).blocks);
  const dusk = duskOf(world, tuning);
  return new SceneRun({ ...shown, dust, strung, heard, struck, joins, seed, dusk });
}
