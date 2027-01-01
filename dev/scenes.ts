import { tuning } from '../src/config/tuning';
import { loadBuiltInContent } from '../src/data/content';
import { SceneSchema, type PoseDef } from '../src/data/sceneSchemas';
import { loadBuiltInScenes, type SceneBook } from '../src/data/sceneContent';
import type { Build } from '../src/sim/build';
import { NO_INPUT } from '../src/sim/player';
import { visit } from '../src/sim/run';
import { createWorld, step, type World } from '../src/sim/world';
import { FightStage } from '../src/stage/fightStage';
import { Picture } from '../src/stage/picture';
import { qualityFromQuery } from '../src/stage/quality';
import { beginScene } from '../src/stage/scenes/begin';
import { destroy, runThatMeets } from './bossRoom';

/**
 * Any scripted scene, stopped at any moment. ?scene=, by its id, and ?t=,
 * from 0 to 1; or ?strip= for so many moments side by side, from ?from= to
 * ?to=, ?cols= in a row. Past 1, play goes on from there. ?sector= from 0 and ?seed= say where, ?way= which
 * of its many ways it goes, and ?build=, ?core=, ?legs=, ?left=, ?right=,
 * ?head= and ?back= with what mech. ?still=1 is as with less movement, and
 * ?brief=1 as when it has been seen before, ?joins=1 as right after the
 * launch. A boss's entrance and end are
 * in the first run from ?seed= on that meets that boss, ?wait= seconds
 * after the doors lock, and with ?door=1 you have just walked in. ?pose= holds one pose instead, with ?round=, ?over=
 * and ?frame= for the camera, and ?strip= goes round it. ?poses= gives a
 * pose more numbers, as JSON. `sceneTo(seconds)` in the console plays on to a moment.
 */
const query = new URLSearchParams(location.search);
const number = (name: string, usual: number): number => Number(query.get(name) ?? usual);
const text = (name: string): string | null => query.get(name) || null;

const strip = number('strip', 0);
const cols = number('cols', Math.min(strip, 4));
const SIZE = strip
  ? {
      width: Math.floor(innerWidth / cols),
      height: Math.floor(innerHeight / Math.ceil(strip / cols)),
    }
  : { width: innerWidth, height: innerHeight };
const host = document.createElement('div');
host.style.cssText = `position:fixed;left:${strip ? -9999 : 0}px;top:0;width:${SIZE.width}px;height:${SIZE.height}px`;
document.body.append(host);
const picture = new Picture(host, qualityFromQuery(query.get('quality')) ?? 'high');
picture.fit({ left: 0, top: 0, ...SIZE });

const content = loadBuiltInContent();
const own = structuredClone(tuning);
const usual = content.builds.get(text('build') ?? 'start')?.slots;
if (!usual) throw new Error('no such build');
const build: Build = {
  core: text('core') ?? usual.core,
  legs: text('legs') ?? usual.legs,
  leftArm: query.has('left') ? text('left') : usual.leftArm,
  rightArm: query.has('right') ? text('right') : usual.rightArm,
  head: query.has('head') ? text('head') : usual.head,
  back: query.has('back') ? text('back') : usual.back,
};
const begun = (seed: number): World =>
  createWorld({ seed, tuning: own, content, build, mode: 'run' });
const pose = text('pose');
const wanted = pose ? undefined : loadBuiltInScenes().scenes.get(text('scene') ?? '');
const world = wanted?.boss
  ? runThatMeets(wanted.boss, number('seed', 3), begun, query.has('door'))
  : begun(number('seed', 3));
if (!wanted?.boss) visit(world, number('sector', 0), 'start');
for (let i = 0; i <= 60 * number('wait', 0); i++) step(world, NO_INPUT);
const stage = new FightStage(picture, own);
stage.build(world);

/** One pose held still, for looking at it from any side. */
function posed(pose: string, round = number('round', 30)): SceneBook {
  const book = loadBuiltInScenes();
  const poses = new Map(book.poses);
  const more = JSON.parse(query.get('poses') ?? '{}') as PoseDef;
  poses.set(pose, { ...poses.get(pose), ...more });
  const from = {
    ...{ round, over: number('over', 12), frame: number('frame', 14) },
    ...{
      lens: number('lens', 30),
      look: [0, number('look', 4.5), 0] as [number, number, number],
      tilt: 0,
    },
  };
  const scene = SceneSchema.parse({
    ...{ id: 'pose', name: 'One pose', kind: 'landing', forward: 180, hand: 'left' },
    vary: { mirror: query.has('mirror') },
    cast: { mech: { path: [{ at: 0, up: number('up', 0), along: 1 }], pose: [{ at: 0, pose }] } },
    shots: [
      { at: 0, from },
      { at: 0.99, home: true },
    ],
  });
  return { long: new Set(), poses, scenes: new Map([['pose', scene]]) };
}

const book = pose ? posed(pose) : loadBuiltInScenes();
const scene = book.scenes.get(pose ? 'pose' : (text('scene') ?? ''));
if (!scene) throw new Error(`no such scene: there are ${[...book.scenes.keys()].join(', ')}`);

const view = { x: world.player.x, y: world.player.y, width: 960, height: 540, zoom: 1 };
// The shapes it needs are built before its first moment, as the game does.
while (!pose && stage.preparing) stage.prepare(world);
// A boss has to have been seen to leave its body.
if (wanted?.kind === 'end') stage.draw(world, 1, view);
const fell = wanted?.kind === 'end' ? destroy(world) : [];
const wish = {
  ...{ book, scene, seed: number('way', 1), fell },
  ...{ still: query.has('still'), brief: query.has('brief'), joins: query.has('joins') },
};
let running = beginScene(world, 1, stage.space, stage.dust, wish);
stage.hold(running);

/** Plays on to a moment without drawing, but for the last of it. */
const draws = picture.draw.bind(picture);
const PACE = 1 / 60;
function playTo(share: number): void {
  if (share > 1) {
    playOn(share - 1);
    return;
  }
  let drawn: typeof draws = draws;
  picture.draw = () => {
    // The last picture drawn is an old one: nothing of it lingers in the next.
    drawn = (shot, finish, dt) => draws(shot, { ...finish, linger: 0 }, dt);
  };
  while (running.share < share - 1e-6 && !running.done) {
    const left = (share - running.share) * running.seconds;
    running.advance(Math.min(PACE, left));
    if (left <= PACE + 1e-9) picture.draw = drawn;
    stage.draw(world, 1, view, running);
  }
  picture.draw = draws;
  if (share === 0) stage.draw(world, 1, view, running);
}

/** Goes on with the fight once the scene is over, by `share` of the scene's length, as the game does. */
let gone = -1;
function playOn(share: number): void {
  if (gone < 0) {
    playTo(1);
    running.dispose();
    stage.release(false, own.sceneDust.hurry);
    gone = 0;
  }
  picture.draw = () => undefined;
  const steps = Math.round(share * running.seconds * 60);
  for (; gone < steps; gone++) {
    if (gone === steps - 1) picture.draw = draws;
    step(world, NO_INPUT);
    stage.draw(world, 1, view);
  }
  picture.draw = draws;
}

if (strip) {
  const sheet = document.createElement('canvas');
  const rows = Math.ceil(strip / cols);
  sheet.width = SIZE.width * cols;
  sheet.height = SIZE.height * rows;
  document.body.append(sheet);
  const pen = sheet.getContext('2d');
  const canvas = host.querySelector('canvas');
  const [first, last] = [number('from', 0), number('to', 1)];
  for (let i = 0; i < strip; i++) {
    const share = first + ((last - first) * i) / Math.max(1, strip - 1);
    if (pose) {
      const turned = posed(pose, number('round', 30) + (i * 360) / strip);
      running.dispose();
      const scene = turned.scenes.get('pose') ?? wish.scene;
      running = beginScene(world, 1, stage.space, stage.dust, { ...wish, book: turned, scene });
      playTo(0);
    } else {
      playTo(share);
    }
    const [x, y] = [(i % cols) * SIZE.width, Math.floor(i / cols) * SIZE.height];
    if (canvas) pen?.drawImage(canvas, x, y, SIZE.width, SIZE.height);
    if (!pen) continue;
    pen.fillStyle = '#fff';
    pen.font = '13px monospace';
    pen.fillText(`${share.toFixed(2)}  ${(share * running.seconds).toFixed(2)} s`, x + 6, y + 16);
  }
} else {
  playTo(number('t', 0.5));
}
/** For filming it: on to a moment, in seconds from its start, and how long it lasts. */
Object.assign(window, {
  sceneTo: (seconds: number) => playTo(seconds / running.seconds),
  sceneSeconds: running.seconds,
});
document.body.dataset.ready = '1';
