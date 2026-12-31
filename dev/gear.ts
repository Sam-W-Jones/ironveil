import { tuning } from '../src/config/tuning';
import { loadBuiltInContent } from '../src/data/content';
import {
  PartDefSchema,
  PatternDefSchema,
  type PartDef,
  type PatternDef,
} from '../src/data/schemas';
import { SLOT_NAMES, type SlotName } from '../src/sim/build';
import { spawnBullet } from '../src/sim/bullets';
import { createEnemy } from '../src/sim/enemies';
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
 * ?with.legs={"dash":{"springs":2}} changes fields of the part in a slot, as
 * src/data/upgrades does, and ?pattern.autocannon={"bounces":2} those of a pattern:
 * the way to look at an ability no part has yet. ?dash=1 dashes at step 25, the
 * way of ?go= in degrees, and ?foes=3 puts that many of ?foe=husk ahead of you,
 * the nearest ?near= pixels off and ?side= below you. ?let=60 lets go of the
 * trigger at that step, ?from=60 begins to hold it only then, ?fire=0 never holds
 * it, and ?hold=1 keeps dash held, for a skate. `onward(10)` in the console takes
 * it ten steps further. ?reach=200 is how far off you point, ?walk=30 walks that
 * way from the start, ?again=60 dashes a second time then, and ?theirs=20 sends
 * that many enemy bullets at you. ?still=1 makes the enemies stand there and take
 * it, ?follow=1 keeps you in the middle of the view, and ?off=-150 stands you off
 * the middle of the room. ?wall=40 stands a block of cover this far ahead of you,
 * and ?thick= is how deep it is.
 * Upgraded parts are named as in the bay: ?core=fission-core^flashpoint.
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
/** Fields as JSON put over others, one level into any that are both objects. */
const over = (was: object, json: string): object => {
  const now = Object.entries(JSON.parse(json) as Record<string, unknown>);
  const from = was as Record<string, unknown>;
  const both = (a: unknown, b: unknown): boolean => [a, b].every((v) => v && typeof v === 'object');
  return {
    ...from,
    ...Object.fromEntries(
      now.map(([key, value]) => [
        key,
        both(from[key], value) ? { ...(from[key] as object), ...(value as object) } : value,
      ]),
    ),
  };
};
const isSlot = (name: string): name is SlotName => (SLOT_NAMES as readonly string[]).includes(name);
for (const [name, id] of query) {
  if (!isSlot(name)) continue;
  if (id !== '' && !content.parts.has(id)) throw new Error(`no part ${id}`);
  Object.assign(player.build, { [name]: id === '' ? null : id });
}
for (const [name, json] of query) {
  const [kind, id] = name.split('.');
  if (kind === 'pattern') {
    const pattern = PatternDefSchema.parse(over(content.patterns.get(id)!, json));
    (content.patterns as Map<string, PatternDef>).set(id, pattern);
  } else if (kind === 'with' && isSlot(id)) {
    const part = PartDefSchema.parse(over(content.parts.get(player.build[id]!)!, json));
    (content.parts as Map<string, PartDef>).set(part.id, part);
  }
}
const takes = query.get('takes');
if (takes) {
  const core = content.parts.get(player.build.core)!;
  Object.assign(core, { takes: Object.fromEntries(takes.split(',').map((t) => t.split(':'))) });
}
player.x = player.prevX = world.arena.width / 2 + number('off', 0);
player.y = player.prevY = world.arena.height / 2;
if (query.has('wall')) {
  const block = {
    x: player.x + number('wall', 40),
    y: player.y - 80,
    w: number('thick', 48),
    h: 160,
  };
  world.arena = { ...world.arena, cover: [block] };
}
const heat = number('heat', 0);
const angle = (number('aim', 60) * Math.PI) / 180;
stage.build(world);
const kind = content.enemies.get(query.get('foe') ?? 'husk')!;
const still = query.get('still') === '1';
if (still) Object.assign(kind, { health: 200 });
for (let i = 0; i < number('foes', 0); i++) {
  const at = {
    x: player.x + number('near', 110) + 40 * i,
    y: player.y + number('side', -40) + 50 * (i % 3),
  };
  const foe = createEnemy(900 + i, kind, at, Math.PI, world.rng);
  foe.age = 10_000;
  if (still) foe.stun = 1e9;
  world.enemies.push(foe);
}
const go = (number('go', 0) * Math.PI) / 180;

for (let i = 0; i < number('theirs', 0); i++) {
  const turn = (i * 2.4) % 1.6;
  const far = 150 + 14 * i;
  const from = {
    x: player.x + Math.cos(angle + turn - 0.8) * far,
    y: player.y + Math.sin(angle + turn - 0.8) * far,
  };
  spawnBullet(world.enemyBullets, from.x, from.y, angle + turn - 0.8 + Math.PI, 150, 6);
}

const zoom = number('zoom', 3);
const reach = number('reach', 200);
const walk = query.has('walk') ? (number('walk', 0) * Math.PI) / 180 : null;
const view = { x: player.x, y: player.y, width: innerWidth, height: innerHeight, zoom };
const turn = (i: number, show: boolean): void => {
  if (i === 24) player.weapon.heat.value = heat * 100;
  const dash = (query.get('dash') === '1' && i === 25) || i === number('again', -1);
  step(world, {
    ...NO_INPUT,
    ...(walk !== null && { moveX: Math.cos(walk), moveY: Math.sin(walk) }),
    ...(dash && { dash, moveX: Math.cos(go), moveY: Math.sin(go) }),
    aimAt: { x: player.x + Math.cos(angle) * reach, y: player.y + Math.sin(angle) * reach },
    dashHeld: query.get('hold') === '1' && i >= 25,
    fire: i >= number('from', 20) && i < number('let', Infinity) && query.get('fire') !== '0',
    ability: query.get('q') === '1' && i === 25,
  });
  if (query.get('follow') === '1') Object.assign(view, { x: player.x, y: player.y });
  if (show) stage.draw(world, 1, view);
};
let done = 0;
const onward = (steps: number): void => {
  // Every step near the end, and before that only as many as keep the lights and sparks going.
  for (const end = done + steps; done < end; done++) turn(done, end - done < 9 || done % 6 === 0);
};
onward(number('steps', 40));
Object.assign(window, { onward, world });
console.log('cost', JSON.stringify(picture.cost()));
document.body.dataset.ready = '1';
