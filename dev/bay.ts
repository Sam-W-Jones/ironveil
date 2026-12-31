import '../src/ui/fonts.css';
import { tuning } from '../src/config/tuning';
import { DEFAULT_BINDINGS } from '../src/input/bindings';
import { inputNames } from '../src/input/names';
import { loadBuiltInContent } from '../src/data/content';
import { bayModel } from '../src/bay/bayInfo';
import { openShare } from '../src/bay/motion';
import { BayStage } from '../src/bay/bayStage';
import { Studio } from '../src/bay/studio';
import { BayView, type Box } from '../src/bay/bayView';
import { Controls } from '../src/game/controls';
import { putPart, type SlotName } from '../src/sim/build';
import { NO_INPUT } from '../src/sim/player';
import { openRefit } from '../src/sim/refit';
import { dropPart } from '../src/sim/salvage';
import { STEPS_PER_SECOND } from '../src/sim/time';
import { createWorld, step, type World } from '../src/sim/world';
import { Picture } from '../src/stage/picture';
import { qualityFromQuery } from '../src/stage/quality';

/**
 * A page for the refit bay's interface alone: the real sim, a few parts on
 * the floor and the bay open over a dark background. Keys and clicks reach
 * the sim as they do in the game. ?scene= picks what it opens on, and
 * ?boxes=1 outlines the areas the 3D stage will draw into. ?scrap=14 plays a
 * run with that much, ?fit.leftArm= fits a part by its id, upgraded or not,
 * ?pick= the slot it shows, and ?ask=0 presses the first upgrade's key once.
 */

const query = new URLSearchParams(location.search);
const scene = query.get('scene') ?? 'equipped';
const host = document.getElementById('host') as HTMLElement;

const own = structuredClone(tuning);
own.enemies.count = 0;
const world: World = createWorld({
  ...{ seed: 7, tuning: own, content: loadBuiltInContent() },
  mode: query.has('scrap') ? 'run' : 'sandbox',
});
if (world.run) world.run.scrap = Number(query.get('scrap'));

const drop = (id: string, offline = false): void => {
  dropPart(world.floor, id, world.player, offline, world.tuning.salvage);
};

/** Opens the bay on a floor part, then points it at `slot`, showing the part fitted or one on the floor. */
function open(slot: Parameters<typeof putPart>[1], browse: boolean): void {
  openRefit(world);
  const refit = world.refit;
  if (!refit) return;
  refit.selected = slot;
  const first = world.floor.items.find(
    (item) => world.content.parts.get(item.partId)?.slot === (slot.endsWith('Arm') ? 'arm' : slot),
  );
  refit.salvageId = browse && first ? first.id : null;
}

function setup(): void {
  const { build } = world.player;
  for (const [name, id] of query) {
    if (name.startsWith('fit.')) putPart(build, name.slice(4) as SlotName, id === '' ? null : id);
  }
  if (scene === 'better') {
    // Faster legs that carry less: some rows up, some down.
    drop('hover-legs');
    open('legs', true);
  } else if (scene === 'refused') {
    putPart(build, 'leftArm', 'charge-lance');
    putPart(build, 'rightArm', 'scattergun');
    drop('scanner');
    open('head', true);
  } else if (scene === 'empty') {
    drop('scattergun');
    open('head', false);
  } else if (scene === 'arm') {
    drop('beam-cutter');
    drop('charge-lance', true);
    open('leftArm', true);
  } else {
    drop('scattergun');
    drop('beam-cutter');
    drop('charge-lance');
    open((query.get('pick') as SlotName | null) ?? 'leftArm', false);
  }
}
setup();
const ask = query.get('ask');
if (ask !== null) step(world, { ...NO_INPUT, upgrade: Number(ask) });

const controls = new Controls(
  { gameArea: host, screens: host, keys: () => DEFAULT_BINDINGS, pads: () => [] },
  tuning.pad,
);
const picture = new Picture(host, qualityFromQuery(query.get('quality')) ?? 'high');
picture.renderer.domElement.style.position = 'absolute';
const stage = new BayStage(new Studio(picture));
const view = new BayView(
  host,
  (keys) => controls.askRefit(keys),
  () => (tuning.refit.dragDeg * Math.PI) / 180,
  () => inputNames('keys', DEFAULT_BINDINGS),
);

const outlines = query.get('boxes') === '1' ? [el(), el()] : [];
function el(): HTMLElement {
  const node = document.createElement('div');
  node.className = 'box';
  host.append(node);
  return node;
}
const place = (node: HTMLElement | undefined, box: Box): void => {
  if (!node) return;
  Object.assign(node.style, {
    left: `${box.x}px`,
    top: `${box.y}px`,
    width: `${box.width}px`,
    height: `${box.height}px`,
  });
};

let last = performance.now();
let owed = 0;
let drawn = 0;
function frame(now: number): void {
  const dt3d = Math.min(0.1, (now - last) / 1000);
  owed += Math.min(0.25, (now - last) / 1000);
  last = now;
  const dt = 1 / STEPS_PER_SECOND;
  while (owed >= dt) {
    owed -= dt;
    step(world, { ...NO_INPUT, ...controls.takeRefit() });
    // Closed: open again on the same parts, so the page never goes blank.
    if (!world.refit && world.floor.items.length > 0) setup2();
  }
  const { refit } = world;
  const model = refit && bayModel(world, world.content);
  if (refit && model) view.show(model, openShare(refit, world.tuning.refit, owed / dt));
  else view.hide();
  const { width, height } = host.getBoundingClientRect();
  picture.fit({ left: 0, top: 0, width, height });
  if (refit && model && width > 0) {
    const shown = model.shown;
    stage.draw(
      {
        world,
        slot: model.selected,
        partId: shown?.partId ?? null,
        offline: shown?.offline ?? false,
        mechBox: view.mechBox(),
        partBox: view.partBox(),
        joins: model.pairs.joins,
        width,
        height,
        turn: view.turn,
      },
      own,
      // The first frames stand still, so that a screenshot need not wait for the turn.
      drawn < 4 ? 5 : dt3d,
    );
    drawn += 1;
    if (drawn > 5) document.body.dataset.ready = '1';
  }
  place(outlines[0], view.mechBox());
  place(outlines[1], view.partBox());
  requestAnimationFrame(frame);
}

/** Opens the bay again on the first part on the floor. */
function setup2(): void {
  openRefit(world);
}

requestAnimationFrame(frame);
