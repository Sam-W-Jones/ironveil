import { PointLight, Texture, Vector3, type BufferGeometry } from 'three';
import { defaultTuning } from '../../src/config/tuning';
import { loadBuiltInContent } from '../../src/data/content';
import { loadBuiltInScenes } from '../../src/data/sceneContent';
import { doorZones } from '../../src/sim/doors';
import { NO_INPUT } from '../../src/sim/player';
import { visit } from '../../src/sim/run';
import { createWorld, statsOf, step, type World } from '../../src/sim/world';
import { Dust } from '../../src/stage/dust';
import { EnemyActors } from '../../src/stage/enemyActor';
import { FightMarks } from '../../src/stage/fightMarks';
import { spaceOf } from '../../src/stage/fightStage';
import { MechActor } from '../../src/stage/mechActor';
import type { Moment } from '../../src/stage/moment';
import { beginScene, stanceOnLegs, type SceneWish } from '../../src/stage/scenes/begin';
import type { Place } from '../../src/stage/scenes/blocking';
import type { SceneRun } from '../../src/stage/scenes/sceneRun';
import { yawOf, type StageView } from '../../src/stage/space';

/** Plays the scripted scenes with everything they need but a picture. */

export const content = loadBuiltInContent();
export const book = loadBuiltInScenes();
export const LEGS = [...content.parts.values()].flatMap((part) =>
  part.slot === 'legs' ? [part.id] : [],
);

/** A run that has just come to a sector, with one part of its build changed. */
export function arrived(seed: number, sector = 0, build = 'start', legs?: string): World {
  const slots = { ...content.builds.get(build)!.slots };
  if (legs) slots.legs = legs;
  const world = createWorld({ seed, tuning: defaultTuning(), content, build: slots, mode: 'run' });
  visit(world, sector, 'start');
  step(world, NO_INPUT);
  return world;
}

/** What the blocking knows of the room a run has just arrived in. */
export function placeIn(world: World): Place {
  const { player, arena, tuning } = world;
  const space = spaceOf(tuning.stage);
  const home = { x: player.x, y: player.y, yaw: yawOf(space, player.aim) };
  return {
    ...{ space, ...home, unit: tuning.stage.modelScale },
    stance: stanceOnLegs(player.build, content),
    homes: { mech: home },
    floor: arena.floor,
    cover: arena.cover,
    doors: doorZones(world),
    holds: { left: true, right: true },
  };
}

/** What the fight's own camera would show: the mech in the middle. */
export const playView = ({ player, tuning }: World): StageView => ({
  ...{ x: player.x, y: player.y, zoom: 1 },
  ...tuning.view,
});

/** Puts a scene on a stage, and gives a way to draw it at any later share of itself. `actors` are those of a fight that it breaks into. */
export function stageScene(
  world: World,
  wish: Omit<SceneWish, 'book'> & Partial<SceneWish>,
  actors?: { readonly mech: MechActor; readonly enemies: EnemyActors },
) {
  const space = spaceOf(world.tuning.stage);
  const [marks, dust, lamp] = [new FightMarks(space), new Dust(), new PointLight()];
  const { mech, enemies } = actors ?? { mech: new MechActor(), enemies: new EnemyActors() };
  const run: SceneRun = beginScene(world, 1, space, dust, { book, ...wish });
  const { width, height: depth } = world.arena;
  const floor = { picture: new Texture(), width, depth };
  let time = 0;
  const draw = (staged: boolean): void => {
    time += run.dt;
    const moment: Moment = {
      ...{ world, stats: statsOf(world), tuning: world.tuning, space, marks },
      ...{ alpha: 1, time, dt: run.dt, mesh: { shadow: false, decals: false } },
      ...{ floor, staging: staged ? run : null },
    };
    marks.begin(run.dt, world.tuning.sparks);
    marks.scars.begin(world, space, run.dt);
    if (staged) run.aim(playView(world));
    mech.draw(moment);
    enemies.draw(moment);
    if (staged) run.draw(moment, mech.shown, lamp);
    dust.step(run.dt);
    marks.end();
  };
  /** Plays on to a share of it, a frame at a time, and calls `each` with every frame drawn. */
  const playTo = (share: number, each: () => void = () => undefined, frame = 1 / 30): void => {
    const whole = share >= 1;
    while (!run.done && (whole || run.share < share - 1e-9)) {
      run.advance(whole ? frame : Math.min(frame, (share - run.share) * run.seconds));
      draw(true);
      each();
    }
  };
  if (wish.fell) {
    // A boss has to have been seen to leave its body.
    const [now, fall] = [[...world.enemies], world.run!.fall];
    world.enemies.splice(0, Infinity, ...wish.fell);
    world.run!.fall = null;
    draw(false);
    world.enemies.splice(0, Infinity, ...now);
    world.run!.fall = fall;
  }
  draw(true);
  return { run, mech, enemies, marks, dust, space, lamp, draw, playTo };
}

/** The lowest point of the mech, over the floor, in model units. */
export function lowestOf(mech: MechActor, world: World): number {
  const root = mech.shown!.rig.root;
  root.updateMatrixWorld(true);
  const at = new Vector3();
  let low = Infinity;
  root.traverseVisible((node) => {
    const { geometry } = node as unknown as { geometry?: BufferGeometry };
    const points = geometry?.getAttribute('position');
    if (!points) return;
    for (let i = 0; i < points.count; i += 3) {
      low = Math.min(low, at.fromBufferAttribute(points, i).applyMatrix4(node.matrixWorld).y);
    }
  });
  return low / world.tuning.stage.modelScale;
}
