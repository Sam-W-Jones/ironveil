import type { SceneBook } from '../../data/sceneContent';
import type { SceneDef, SceneSound, StanceKind } from '../../data/sceneSchemas';
import { FRAMES } from '../../models/frame';
import { ModelRandom } from '../../models/random';
import type { Content } from '../../data/content';
import type { EnemyDef } from '../../data/schemas';
import { partOf, type Build } from '../../sim/build';
import type { Enemy } from '../../sim/enemies';
import { isSecond } from '../../sim/pair';
import type { World } from '../../sim/world';
import type { Dust } from '../dust';
import { yawOf, type Space } from '../space';
import { wearOf } from '../wear';
import { blockingOf, type Place } from './blocking';
import type { Home, Homes } from './cast';
import { SceneRun } from './sceneRun';

/** What is asked of one showing. */
export interface SceneWish {
  readonly book: SceneBook;
  readonly scene: SceneDef;
  /** Which of its many ways it goes this time. */
  readonly seed: number;
  /** Only the end of it, for those who have seen it. */
  readonly brief?: boolean;
  /** With still pictures only. */
  readonly still?: boolean;
  /** Told of each sound as it comes. */
  readonly heard?: (sound: SceneSound) => void;
}

/** What kind of legs a mech has, as far as poses go. */
export function stanceOnLegs(build: Build, content: Content): StanceKind {
  const { body } = wearOf(build, content);
  if (body.four) return 'four';
  if (partOf(content, build.legs, 'legs').model.gait === 'hover') return 'floating';
  return FRAMES[body.legs].legs.shinStyle === 'reversed' ? 'reversed' : 'plain';
}

/** Where everyone stands `alpha` of the way through the world's last step. A boss that has just been destroyed is where it fell. */
function homesOf(
  { player, enemies, run, content }: World,
  alpha: number,
  space: Space,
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
  const looks = ({ model }: EnemyDef): Pick<Home, 'stance' | 'size'> => {
    const build = 'mech' in model ? content.builds.get(model.mech) : undefined;
    return { stance: build ? stanceOnLegs(build.slots, content) : 'plain', size: model.scale };
  };
  const bosses = enemies.filter(({ def }) => def.rank === 'boss');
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
      size: 1,
    },
    ...(boss && { boss }),
    ...(bosses.some(isSecond) && { second: foe(bosses.find(isSecond)) }),
  };
}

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
  const choice = wearOf(player.build, content);
  const homes = homesOf(world, alpha, space);
  // A landing is about your mech, and the rest about the boss.
  const mark = scene.kind !== 'landing' && homes.boss ? 'boss' : 'mech';
  const { x, y, yaw } = homes[mark] ?? homes.mech;
  const { stance } = homes.mech;
  const place: Place = {
    ...{ space, x, y, yaw, stance, homes },
    unit: tuning.stage.modelScale,
    floor: arena.floor,
    cover: arena.cover,
    holds: { left: choice.left?.mount === 'hand', right: choice.right?.mount === 'hand' },
  };
  return new SceneRun({
    ...{ scene, space, homes, tuning, dust },
    poses: book.poses,
    blocking: blockingOf(scene, place, () => random.next()),
    mark,
    brief: wish.brief ?? false,
    still: wish.still ?? false,
    heard: wish.heard ?? (() => undefined),
  });
}
