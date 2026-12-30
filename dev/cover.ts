import { tuning } from '../src/config/tuning';
import { loadBuiltInContent } from '../src/data/content';
import type { Rect } from '../src/data/schemas';
import { buildArena } from '../src/sim/arena';
import { visit } from '../src/sim/run';
import { createWorld } from '../src/sim/world';
import { FightStage } from '../src/stage/fightStage';
import { Picture } from '../src/stage/picture';
import { qualityFromQuery } from '../src/stage/quality';
import { putCrates } from './crates';

/**
 * Cover of every size the rooms have, side by side, as a sector builds and
 * lights it: ?sector= from 0, ?page= for which sizes, ?x=, ?y= and ?zoom=
 * for the view, ?quality=, ?crates= for made-up crates: see crates.ts.
 */
const query = new URLSearchParams(location.search);
const number = (name: string, usual: number): number => Number(query.get(name) ?? usual);

/** Rows of blocks, each a width and a height in pixels, laid out left to right. */
const PAGES: readonly (readonly (readonly [number, number])[])[][] = [
  [
    [
      [56, 56],
      [56, 56],
      [56, 56],
      [72, 72],
      [72, 72],
      [84, 84],
      [84, 84],
      [80, 80],
      [64, 64],
    ],
    [
      [64, 88],
      [64, 88],
      [72, 56],
      [72, 56],
      [48, 60],
      [48, 60],
      [130, 80],
      [130, 80],
    ],
    [
      [120, 100],
      [120, 100],
      [220, 84],
      [220, 84],
    ],
  ],
  [
    [
      [150, 36],
      [150, 36],
      [200, 36],
      [170, 40],
      [96, 48],
    ],
    [
      [90, 40],
      [90, 40],
      [100, 36],
      [210, 44],
      [210, 44],
      [96, 48],
    ],
    [
      [36, 110],
      [36, 110],
      [40, 180],
      [40, 180],
      [48, 190],
      [48, 190],
      [44, 170],
      [36, 60],
      [36, 60],
      [36, 150],
      [40, 120],
      [40, 260],
    ],
  ],
  // As small and as large as a room's data may ask for.
  [
    [
      [16, 16],
      [16, 16],
      [24, 24],
      [16, 60],
      [16, 60],
      [60, 16],
      [60, 16],
      [30, 140],
      [30, 30],
    ],
    [
      [300, 200],
      [300, 200],
      [80, 220],
      [80, 220],
    ],
  ],
];

const cover: Rect[] = [];
let top = 50;
for (const row of PAGES[number('page', 0)] ?? []) {
  const used = row.reduce((sum, [w]) => sum + w, 0);
  const gap = (960 - used) / (row.length + 1);
  let left = gap;
  for (const [w, h] of row) {
    cover.push({ x: Math.round(left), y: top, w, h });
    left += w + gap;
  }
  top += Math.max(...row.map(([, h]) => h)) + 62;
}

const picture = new Picture(document.body, qualityFromQuery(query.get('quality')) ?? 'high');
picture.fit({ left: 0, top: 0, width: innerWidth, height: innerHeight });
const own = structuredClone(tuning);
const world = createWorld({ seed: 3, tuning: own, content: loadBuiltInContent(), mode: 'run' });
visit(world, number('sector', 0), 'fight');
if (world.run) world.run.phase = 'cleared';
world.enemies.length = 0;
[world.player.x, world.player.y] = [930, 500];
[world.player.prevX, world.player.prevY] = [930, 500];
world.arena = buildArena({
  id: 'cover',
  width: 960,
  height: 560,
  wallThickness: 24,
  cover,
  playerStart: { x: 930, y: 500 },
});
putCrates(world, query.get('crates'));
const stage = new FightStage(picture, own);
const start = performance.now();
stage.build(world);
console.log(`room in ${Math.round(performance.now() - start)} ms`);
for (let i = 0; i < 2; i++) {
  stage.draw(world, 1, {
    x: number('x', 480),
    y: number('y', 270),
    width: 960,
    height: 540,
    zoom: number('zoom', 1),
  });
}
console.log('cost', picture.cost());
document.body.dataset.ready = '1';
