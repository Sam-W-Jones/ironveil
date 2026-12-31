import { tuning } from '../src/config/tuning';
import { loadBuiltInContent } from '../src/data/content';
import { putPart } from '../src/sim/build';
import { createEnemy } from '../src/sim/enemies';
import { NO_INPUT, type PlayerInput } from '../src/sim/player';
import { spawnBullet } from '../src/sim/bullets';
import { createWorld, step, type World } from '../src/sim/world';
import { FightStage } from '../src/stage/fightStage';
import { Picture } from '../src/stage/picture';
import { qualityFromQuery } from '../src/stage/quality';

/**
 * The upgraded arms at work, as a still: ?arm=missile-pod^painted picks the
 * arm (in the left hand, the right one empty), ?scene= says what happens and
 * ?steps= how long before the picture is taken. ?zoom= is the view. Scenes:
 *   fire     holds the trigger at three Husks in a row
 *   paint    sweeps the aim over five Husks, then lets go at ?release=
 *   rain     as fire, with enemy bullets flying in from the right (grind, flash load, parry, mirror face)
 *   dash     dashes right with the trigger held, at a Husk (ram, quickdraw)
 *   cut      swings the blade at a Husk and a bullet (lunge, parry)
 *   far      one Husk far off, and the aim at a point between (sent out)
 */
const query = new URLSearchParams(location.search);
const number = (name: string, usual: number): number => Number(query.get(name) ?? usual);
const picture = new Picture(document.body, qualityFromQuery(query.get('quality')) ?? 'high');
picture.fit({ left: 0, top: 0, width: innerWidth, height: innerHeight });
const own = structuredClone(tuning);
own.enemies.count = 0;
const stage = new FightStage(picture, own);
const content = loadBuiltInContent();
const world: World = createWorld({ seed: 3, tuning: own, content, invulnerable: true });
world.arena = { ...world.arena, cover: [] };
const { player } = world;
const arm = query.get('arm') ?? 'autocannon';
putPart(player.build, 'leftArm', arm);
putPart(player.build, 'rightArm', query.get('other') || null);
player.x = player.prevX = world.arena.width / 2 - 200;
player.y = player.prevY = world.arena.height / 2;
stage.build(world);
const husk = content.enemies.get('husk')!;
const scene = query.get('scene') ?? 'fire';
const foes = (spots: [number, number][]): void => {
  spots.forEach(([dx, dy], i) => {
    const foe = createEnemy(
      900 + i,
      husk,
      { x: player.x + dx, y: player.y + dy },
      Math.PI,
      world.rng,
    );
    foe.age = 10_000;
    foe.idle = 1e9;
    Object.assign(foe, { def: { ...husk, moveSpeed: 0, contactDamage: 0, health: 1e5 } });
    world.enemies.push(foe);
  });
};
const at = (dx: number, dy: number) => ({ x: player.x + dx, y: player.y + dy });
if (scene === 'fire')
  foes([
    [260, -70],
    [300, 0],
    [340, 70],
  ]);
if (scene === 'paint')
  foes([
    [260, -120],
    [300, -60],
    [340, 0],
    [300, 60],
    [260, 120],
  ]);
if (scene === 'rain') foes([[330, 0]]);
if (scene === 'dash')
  foes([
    [90, 0],
    [140, 40],
  ]);
if (scene === 'cut') foes([[50, 0]]);
if (scene === 'far') foes([[420, 0]]);
const zoom = number('zoom', 2.2);
const release = number('release', 120);
const steps = number('steps', 90);
for (let i = 0; i < steps; i++) {
  player.weapon.heat.value = 0;
  let input: PlayerInput = { ...NO_INPUT, aimAt: at(200, 0), fire: i >= 10 };
  if (scene === 'paint') {
    const k = Math.min(4, Math.floor((i - 10) / 16));
    const spot = world.enemies[Math.max(0, k)];
    input = {
      ...NO_INPUT,
      aimAt: spot ? { x: spot.x, y: spot.y } : at(200, 0),
      fire: i >= 10 && i < release,
    };
  }
  if (scene === 'rain') {
    if (i % 14 === 0)
      for (const dy of [-30, 0, 30])
        spawnBullet(world.enemyBullets, player.x + 300, player.y + dy, Math.PI, 150, 4);
  }
  if (scene === 'dash') input = { ...input, dash: i === 40, moveX: 1, fire: true };
  if (scene === 'cut') {
    if (i === 30) spawnBullet(world.enemyBullets, player.x + 70, player.y + 4, Math.PI, 100, 4);
    input = { ...input, fire: i === 30 || i === 31 };
  }
  if (scene === 'far') input = { ...input, aimAt: at(330, 0), fire: false };
  step(world, input);
  stage.draw(world, 1, {
    x: player.x + (scene === 'far' || scene === 'paint' ? 120 : 100),
    y: player.y,
    width: innerWidth,
    height: innerHeight,
    zoom,
  });
}
console.log('cost', JSON.stringify(picture.cost()));
document.body.dataset.ready = '1';
