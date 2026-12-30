import { OrthographicCamera, Scene } from 'three';
import { tuning } from '../src/config/tuning';
import { loadBuiltInContent } from '../src/data/content';
import { createWorld } from '../src/sim/world';
import { visit } from '../src/sim/run';
import { spaceOf } from '../src/stage/fightStage';
import { Floor } from '../src/stage/floor';
import { floorLook } from '../src/stage/floorLook';
import { Picture } from '../src/stage/picture';
import { placeOf } from '../src/stage/place';
import { aimStageCamera } from '../src/stage/stageCamera';
import { measureFloor } from './floorMeasure';

/**
 * The floor of one sector's place alone, in the largest room there is, with no
 * cover and a door in every wall, as large as it is in play: ?sector= from 0,
 * and any number in tuning.floor by its name, as in &grain=1. Its measures are
 * left on the page for tests/e2e/floor.spec.ts, which sets limits to them.
 */
const WIDTH = 1600;
const HEIGHT = 1000;
/** How far in from the walls it is measured: past the shade they cast. */
const INSET = 70;

const query = new URLSearchParams(location.search);
const picture = new Picture(document.body, 'high');
picture.fit({ left: 0, top: 0, width: WIDTH, height: HEIGHT });
const own = structuredClone(tuning);
for (const [key, value] of query) {
  if (typeof Reflect.get(own.floor, key) === 'number') Reflect.set(own.floor, key, Number(value));
}
const world = createWorld({ seed: 3, tuning: own, content: loadBuiltInContent(), mode: 'run' });
visit(world, Number(query.get('sector') ?? 0), 'start');
const space = spaceOf(own.stage);
const doorways = [
  { x: WIDTH / 2 - 48, y: 0, w: 96, h: 24 },
  { x: WIDTH / 2 - 48, y: HEIGHT - 24, w: 96, h: 24 },
  { x: 0, y: HEIGHT / 2 - 48, w: 24, h: 96 },
  { x: WIDTH - 24, y: HEIGHT / 2 - 48, w: 24, h: 96 },
];
const plan = {
  arena: { width: WIDTH, height: HEIGHT, walls: [], cover: [] },
  place: placeOf(world),
  doorways,
};
const floor = new Floor(picture.renderer, plan, space, floorLook(world), 2);
const scene = new Scene();
scene.add(floor.mesh);
const camera = new OrthographicCamera();
// The view is of the floor itself, not of the bullets' plane above it, so that it fills the picture.
const view = { x: WIDTH / 2, y: HEIGHT / 2, width: WIDTH, height: HEIGHT, zoom: 1 };
aimStageCamera(camera, { ...space, plane: 0 }, view);
const { exposure, bloom } = own.stage;
picture.draw({ scene, camera }, { exposure, bloom }, 0);

const copy = document.createElement('canvas');
[copy.width, copy.height] = [WIDTH, HEIGHT];
const context = copy.getContext('2d')!;
context.drawImage(picture.renderer.domElement, 0, 0, WIDTH, HEIGHT);
const measure = measureFloor(context.getImageData(0, 0, WIDTH, HEIGHT), INSET);
console.log(measure);
document.body.dataset.measure = JSON.stringify(measure);
