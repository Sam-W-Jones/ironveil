import { tuning } from '../src/config/tuning';
import { loadBuiltInContent } from '../src/data/content';
import { NO_INPUT } from '../src/sim/player';
import { visit } from '../src/sim/run';
import { currentRoom } from '../src/sim/runState';
import { SLOT_NAMES } from '../src/sim/build';
import { createWorld, step } from '../src/sim/world';
import { hashOf } from '../src/stage/effects';
import { FightStage, spaceOf } from '../src/stage/fightStage';
import type { Moment } from '../src/stage/moment';
import { chargeEnded, scarMachine, scorchShell } from '../src/stage/scarWatch';
import { Picture } from '../src/stage/picture';
import { qualityFromQuery } from '../src/stage/quality';
import { measureScars, movingMask, type ScarMeasure } from './scarMeasure';

/**
 * The floor of one room of a run, empty, with the most marks it can hold laid
 * over it: ?sector= from 0, ?seed=, ?quality=, ?fill=0 for none. It draws the
 * room both ways and leaves how far the marks stray, for tests/e2e/scars.spec.ts.
 */
const query = new URLSearchParams(location.search);
const number = (name: string, usual: number): number => Number(query.get(name) ?? usual);
const WIDTH = number('width', 1280);
const HEIGHT = number('height', 720);
const picture = new Picture(document.body, qualityFromQuery(query.get('quality')) ?? 'high');
picture.fit({ left: 0, top: 0, width: WIDTH, height: HEIGHT });
const own = structuredClone(tuning);
// Any number of the tuning by its name, as scars.most=100 or veil.rimLight=0; a bare name is one of the marks'.
for (const [key, value] of query) {
  const [group, name] = key.includes('.') ? key.split('.') : ['scars', key];
  const values = Reflect.get(own, group ?? '') as object | undefined;
  if (values && typeof Reflect.get(values, name ?? '') === 'number') {
    Reflect.set(values, name ?? '', Number(value));
  }
}
const stage = new FightStage(picture, own);
const world = createWorld({
  seed: number('seed', 3),
  tuning: own,
  content: loadBuiltInContent(),
  invulnerable: true,
  mode: 'run',
});
if (!visit(world, number('sector', 0), 'fight')) console.error('no fight room there');
if (world.run && currentRoom(world.run).encounterId) {
  world.run.phase = 'cleared';
  world.run.lift = world.room.lift ?? null;
}
// ?veil=1: every part that can be, the Veil's.
if (query.get('veil') === '1') {
  const { build } = world.player;
  for (const slot of SLOT_NAMES) {
    const kind = slot.endsWith('Arm') ? 'arm' : slot;
    const part = [...world.content.parts.values()].find(
      (p) => p.slot === kind && p.tier === 'veil',
    );
    if (part) build[slot] = part.id;
  }
}
// Out of the way of the marks, and of the pictures' difference.
[world.player.x, world.player.y] = [60, 60];
stage.build(world);
const { width, height } = world.arena;
const zoom = Math.min(WIDTH / width, HEIGHT / height);
// ?look=x,y,zoom for a closer look.
const look = query.get('look')?.split(',').map(Number);
const view = look
  ? { x: look[0] ?? 0, y: look[1] ?? 0, width: WIDTH, height: HEIGHT, zoom: look[2] ?? 1 }
  : { x: width / 2, y: height / 2, width: WIDTH, height: HEIGHT, zoom };

/** Frames played before a picture: the marks settle in over 0.3 s and the fades are done in the shader. */
const FRAMES = Number(query.get('frames') ?? 30);

/** Plays on, enough for every mark to have settled in. */
function play(frames: number): void {
  for (let i = 0; i < frames; i++) {
    step(world, NO_INPUT);
    stage.draw(world, 1, view);
  }
}

function pixels(): ImageData {
  const copy = document.createElement('canvas');
  [copy.width, copy.height] = [WIDTH, HEIGHT];
  const context = copy.getContext('2d')!;
  context.drawImage(picture.renderer.domElement, 0, 0, WIDTH, HEIGHT);
  return context.getImageData(0, 0, WIDTH, HEIGHT);
}

/** Every kind, every size there is, and a heap of scorches on one spot: the worst the cap allows. */
function fill(): void {
  const { scars } = stage;
  const { floor } = world.arena;
  const look = own.scars;
  const spot = (i: number, salt: number): [number, number] => [
    floor.x + 30 + hashOf(i, salt, 71) * (floor.w - 60),
    floor.y + 30 + hashOf(i, salt, 72) * (floor.h - 60),
  ];
  const big = Math.round(look.most * (1 - look.chipShare));
  const small = Math.round(look.most) - big;
  for (let i = 0; i < big; i++) {
    const [x, y] = spot(i, 1);
    const sort = i % 3;
    if (sort === 0) scars.scorch(x, y, 12 + hashOf(i, 2, 73) * 58, own.scars.bossDark);
    else scars.piece(x, y, 8 + 10 * hashOf(i, 3, 74), '#d8a27c', sort === 1, 0);
  }
  for (let i = 0; i < small; i++) {
    const [x, y] = spot(i, 4);
    scars.pock(x, y);
  }
  const [mx, my] = [width / 2, height / 2];
  // Heaped on one spot, as when a fight is held there. They push others out, so these are the last.
  for (let i = 0; i < 6; i++) scars.scorch(mx + i * 3, my - i * 2, 60, own.scars.bossDark);
}

/** ?demo=1: what a fight leaves, by the same code that leaves it, in the middle of the room. */
function demo(): void {
  const { arena } = world;
  const moment = {
    world,
    tuning: own,
    space: spaceOf(own.stage),
    marks: { scars: stage.scars },
    dt: 0,
  } as unknown as Moment;
  const [mx, my] = [width / 2, height / 2];
  // Shells, small and large; deaths of a small, an ordinary, a large machine and a boss.
  for (const [i, radius] of [60, 90, 130, 170].entries()) {
    scorchShell(stage.scars, own, mx - 360 + i * 70, my - 120, radius);
  }
  for (const [i, radius] of [9, 14, 24, 46].entries()) {
    scarMachine(moment, mx - 300 + i * 130, my + 20, radius, '#d8a27c', radius > 40);
  }
  const block = arena.cover[0];
  if (block)
    chargeEnded(moment, {
      x: block.x - 16,
      y: block.y + block.h / 2,
      def: { radius: 14 },
    } as never);
  // A gun held on a wall: pocks and grit along its foot.
  const wall = arena.floor;
  for (let i = 0; i < 40; i++)
    stage.scars.pock(wall.x + 200 + i * 6 + (i % 3) * 2, wall.y + 3 + (i % 5));
}

/**
 * ?hitch=1: how long the frame with the first scorch of a run takes, beside
 * the frames round it, in milliseconds. With ?cold=1 the shader is not built
 * ahead of it, to show what that costs.
 */
function hitch(): void {
  if (query.get('cold') === '1') stage.scars.warm = () => {};
  const gl = picture.renderer.getContext();
  const timed = (): number => {
    step(world, NO_INPUT);
    const began = performance.now();
    stage.draw(world, 1, view);
    gl.finish();
    return performance.now() - began;
  };
  // The shapes that are built ahead take the first frames.
  for (let i = 0; i < 2000 && stage.report().preparing; i++) timed();
  const middle = (list: number[]): number => list.sort((a, b) => a - b)[list.length >> 1] ?? 0;
  const before = Array.from({ length: 15 }, timed);
  const programs = (): number => picture.renderer.info.programs?.length ?? 0;
  const built = programs();
  stage.scars.scorch(width / 2, height / 2, 30, own.scars.shellDark);
  const first = timed();
  const after = Array.from({ length: 15 }, timed);
  const result = {
    before: middle(before),
    first,
    after: middle(after),
    prepared: !stage.report().preparing,
    // Shaders the first scorch had to build: none, if it was built ahead.
    built: programs() - built,
  };
  console.log(result);
  document.body.dataset.measure = JSON.stringify(result);
  document.body.dataset.ready = '1';
}

/**
 * The room drawn bare and then with marks, and how far they stray. One page
 * does all of it, since each page costs a renderer and a floor to paint:
 * the room bare (for its cost), with the most marks (data-measure), and with
 * ?loud=1 also the same marks made far too strong, to show the limits refuse
 * them (data-loud).
 */
function compare(): void {
  play(FRAMES);
  const before = pixels();
  // A second picture of the bare room shows what moves by itself, which is not the marks'.
  play(FRAMES);
  const moving = movingMask(before, pixels());
  document.body.dataset.bare = JSON.stringify(picture.cost());
  /** How far in from the walls it is measured: past the doors, whose lights move. */
  const INSET = 70 * (WIDTH / 1280);
  const room = {
    left: (0 - view.x) * view.zoom + WIDTH / 2,
    top: (0 - view.y) * view.zoom + HEIGHT / 2,
    right: (width - view.x) * view.zoom + WIDTH / 2,
    bottom: (height - view.y) * view.zoom + HEIGHT / 2,
  };
  const mech = {
    x: (60 - view.x) * view.zoom + WIDTH / 2,
    y: (60 - view.y) * view.zoom + HEIGHT / 2,
  };
  const marked = (): ScarMeasure => {
    if (query.get('demo') === '1') demo();
    else fill();
    play(FRAMES);
    return measureScars(
      before,
      pixels(),
      (x, y) =>
        x < room.left + INSET ||
        x > room.right - INSET ||
        y < room.top + INSET ||
        y > room.bottom - INSET ||
        // Beyond the reach of the lamp it carries, which tests/e2e/scars.spec.ts allows for.
        Math.hypot(x - mech.x, y - mech.y) < own.light.lampRadius * view.zoom ||
        moving(x, y),
    );
  };
  const measure = marked();
  console.log(measure, stage.report().scars, picture.cost());
  document.body.dataset.measure = JSON.stringify(measure);
  document.body.dataset.cost = JSON.stringify(picture.cost());
  // ?keep=1 leaves them on the page, to be looked at.
  if (query.get('keep') === '1') {
    document.body.dataset.ready = '1';
    return;
  }
  // The marks gone again, nothing may be counted as one.
  stage.scars.clear();
  play(FRAMES);
  document.body.dataset.still = JSON.stringify(
    measureScars(before, pixels(), (x, y) => moving(x, y)),
  );
  if (query.get('loud') === '1') {
    own.scars.bossDark = 0.9;
    own.scars.plateLift = 3;
    document.body.dataset.loud = JSON.stringify(marked());
  }
  document.body.dataset.ready = '1';
}

if (query.get('hitch') === '1') hitch();
else compare();
