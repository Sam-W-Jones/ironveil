import { tuning } from '../src/config/tuning';
import { loadBuiltInContent } from '../src/data/content';
import { SLOT_NAMES, type SlotName } from '../src/sim/build';
import { NO_INPUT } from '../src/sim/player';
import { createWorld, step } from '../src/sim/world';
import { FightStage } from '../src/stage/fightStage';
import { Picture } from '../src/stage/picture';
import { qualityFromQuery } from '../src/stage/quality';

/**
 * Your own parts at work: ?rightArm=arc-blade and so on for any slot, with
 * the trigger held from step 20 for ?steps=. ?q=1 presses Q at step 25,
 * ?heat=0.8 starts that hot, ?aim= is in degrees, ?zoom= the view.
 * ?takes=head:arm,back:arm makes the core give those slots to those kinds.
 */
const query = new URLSearchParams(location.search);
const number = (name: string, usual: number): number => Number(query.get(name) ?? usual);
const picture = new Picture(document.body, qualityFromQuery(query.get('quality')) ?? 'high');
picture.fit({ left: 0, top: 0, width: innerWidth, height: innerHeight });
const own = structuredClone(tuning);
own.enemies.count = 0;
const stage = new FightStage(picture, own);
const content = loadBuiltInContent();
const world = createWorld({ seed: 3, tuning: own, content, invulnerable: true });
world.arena = { ...world.arena, cover: [] };
const { player } = world;
const isSlot = (name: string): name is SlotName => (SLOT_NAMES as readonly string[]).includes(name);
for (const [name, id] of query) {
  if (!isSlot(name)) continue;
  if (id !== '' && !content.parts.has(id)) throw new Error(`no part ${id}`);
  Object.assign(player.build, { [name]: id === '' ? null : id });
}
const takes = query.get('takes');
if (takes) {
  const core = content.parts.get(player.build.core)!;
  Object.assign(core, { takes: Object.fromEntries(takes.split(',').map((t) => t.split(':'))) });
}
player.x = player.prevX = world.arena.width / 2;
player.y = player.prevY = world.arena.height / 2;
const heat = number('heat', 0);
const angle = (number('aim', 60) * Math.PI) / 180;
stage.build(world);

const zoom = number('zoom', 3);
const view = { x: player.x, y: player.y, width: innerWidth, height: innerHeight, zoom };
for (let i = 0; i < number('steps', 40); i++) {
  if (i === 24) player.weapon.heat.value = heat * 100;
  step(world, {
    ...NO_INPUT,
    aimAt: { x: player.x + Math.cos(angle) * 200, y: player.y + Math.sin(angle) * 200 },
    fire: i >= 20,
    ability: query.get('q') === '1' && i === 25,
  });
  stage.draw(world, 1, view);
}
console.log('cost', JSON.stringify(picture.cost()));
document.body.dataset.ready = '1';
