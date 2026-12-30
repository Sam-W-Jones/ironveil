import { tuning } from '../src/config/tuning';
import { loadBuiltInContent } from '../src/data/content';
import { createEnemy } from '../src/sim/enemies';
import { NO_INPUT } from '../src/sim/player';
import { createWorld, step } from '../src/sim/world';
import { FightStage } from '../src/stage/fightStage';
import { Picture } from '../src/stage/picture';
import { qualityFromQuery } from '../src/stage/quality';

/**
 * Enemies in the fight's own light: ?ids=ram,lancer stands them in a row,
 * ?trait=swift makes them elites, ?hp=0.5 leaves them that share of their
 * health. It plays ?steps=, or with ?stop=0.7 until one is that far through a
 * warning. ?far= is how far from them you stand, ?zoom= the view. Bullets are
 * plain dots here: the game draws them with Phaser.
 */
const query = new URLSearchParams(location.search);
const number = (name: string, usual: number): number => Number(query.get(name) ?? usual);
const picture = new Picture(document.body, qualityFromQuery(query.get('quality')) ?? 'high');
picture.fit({ left: 0, top: 0, width: innerWidth, height: innerHeight });
const own = structuredClone(tuning);
own.enemies.count = 0;
const stage = new FightStage(picture, own);
const content = loadBuiltInContent();
const world = createWorld({ seed: number('seed', 3), tuning: own, content, invulnerable: true });
world.arena = { ...world.arena, cover: [] };
const middle = { x: world.arena.width / 2, y: world.arena.height / 2 };
const far = number('far', 130);
Object.assign(world.player, { x: middle.x, y: middle.y + far, prevX: middle.x });
world.player.prevY = world.player.y;

const ids = (query.get('ids') ?? 'husk').split(',');
const gap = number('gap', 110);
ids.forEach((id, i) => {
  const def = content.enemies.get(id);
  if (!def) throw new Error(`no enemy ${id}: ${[...content.enemies.keys()].join()}`);
  const at = { x: middle.x + (i - (ids.length - 1) / 2) * gap, y: middle.y - far / 2 };
  const trait = content.elites.get(query.get('trait') ?? '') ?? null;
  const enemy = createEnemy(world.spawner.nextId, def, at, Math.PI / 2, world.rng, { trait });
  world.spawner.nextId += 1;
  enemy.harm = def.health * (1 - number('hp', 1));
  world.enemies.push(enemy);
});
stage.build(world);

const zoom = number('zoom', 1.6);
const view = { x: middle.x, y: middle.y, width: innerWidth, height: innerHeight, zoom };
const stop = number('stop', 2);
let steps = 0;
for (; steps < number('steps', stop < 2 ? 900 : 120); steps++) {
  step(world, NO_INPUT);
  stage.draw(world, 1, view);
  if (world.enemies.some(({ warning }) => (warning?.share ?? 0) >= stop)) break;
}

const over = document.body.appendChild(document.createElement('canvas'));
over.width = innerWidth;
over.height = innerHeight;
const pen = over.getContext('2d');
if (pen) {
  pen.fillStyle = own.bullets.enemyColor;
  const { x, y, radius, count } = world.enemyBullets;
  for (let i = 0; i < count; i++) {
    pen.beginPath();
    const px = (x[i]! - middle.x) * zoom + innerWidth / 2;
    pen.arc(px, (y[i]! - middle.y) * zoom + innerHeight / 2, radius[i]! * zoom, 0, 7);
    pen.fill();
  }
}
console.log('steps', steps, 'shells', world.shells.length, 'cost', JSON.stringify(picture.cost()));
document.body.dataset.ready = '1';
