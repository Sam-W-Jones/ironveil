import { tuning } from '../src/config/tuning';
import { loadBuiltInContent } from '../src/data/content';
import { applySettings } from '../src/save/applySettings';
import { createEnemy, healthOf } from '../src/sim/enemies';
import { NO_INPUT } from '../src/sim/player';
import { visit } from '../src/sim/run';
import { stepsIn } from '../src/sim/time';
import { createWorld, step } from '../src/sim/world';
import { FightStage } from '../src/stage/fightStage';
import { Picture } from '../src/stage/picture';
import { qualityFromQuery } from '../src/stage/quality';

/**
 * Enemies in the fight's own light: ?ids=ram,lancer stands them in a row,
 * ?trait=swift makes them elites (or a list, one each, with a + for two traits), ?hp=0.5 leaves them
 * that share of their health and ?phase=1 puts a boss in a later phase. It
 * plays ?steps=, or with ?stop=0.7 until one is that far through a warning.
 * ?far= is how far from them you stand, ?zoom= the view, and ?sector= from 0
 * gives them a sector's floor and light. ?still=1 lets nothing act, and has
 * them face ?turn= degrees round from right. ?hit=0 shows a shot landing, that
 * many steps ago, ?fall=0.5 the first of them that far through coming apart,
 * and ?calm=1 turns the flashes off. Bullets are plain dots here: the game
 * draws them with Phaser.
 */
const query = new URLSearchParams(location.search);
const number = (name: string, usual: number): number => Number(query.get(name) ?? usual);
const picture = new Picture(document.body, qualityFromQuery(query.get('quality')) ?? 'high');
picture.fit({ left: 0, top: 0, width: innerWidth, height: innerHeight });
const own = structuredClone(tuning);
own.enemies.count = 0;
if (query.get('calm') === '1') applySettings({ flashes: false }, own);
const stage = new FightStage(picture, own);
const content = loadBuiltInContent();
const sector = query.get('sector');
const world = createWorld({
  seed: number('seed', 3),
  tuning: own,
  content,
  invulnerable: true,
  mode: sector === null ? 'sandbox' : 'run',
});
if (world.run) {
  visit(world, Number(sector), 'fight');
  // Nothing of the room's own comes in.
  world.run.phase = 'quiet';
}
world.arena = { ...world.arena, cover: [] };
const middle = { x: world.arena.width / 2, y: world.arena.height / 2 };
const far = number('far', 130);
Object.assign(world.player, { x: middle.x, y: middle.y + far, prevX: middle.x });
world.player.prevY = world.player.y;

const ids = (query.get('ids') ?? 'husk').split(',');
const traits = (query.get('trait') ?? '').split(',');
const gap = number('gap', 110);
ids.forEach((id, i) => {
  const def = content.enemies.get(id);
  if (!def) throw new Error(`no enemy ${id}: ${[...content.enemies.keys()].join()}`);
  const at = { x: middle.x + (i - (ids.length - 1) / 2) * gap, y: middle.y - far / 2 };
  // A + joins two traits, as late elites have: ?trait=plated+swift.
  const these = (traits[i % traits.length] ?? '')
    .split('+')
    .flatMap((id) => content.elites.get(id) ?? []);
  const enemy = createEnemy(world.spawner.nextId, def, at, Math.PI / 2, world.rng, {
    traits: these,
  });
  world.spawner.nextId += 1;
  enemy.harm = healthOf(enemy) * (1 - number('hp', 1));
  enemy.phase = number('phase', 0);
  world.enemies.push(enemy);
});
stage.build(world);

const zoom = number('zoom', 1.6);
const still = query.get('still') === '1';
// With nothing going on, they are what there is to look at.
const eye = still ? { x: middle.x, y: middle.y - far / 2 } : middle;
const view = { ...eye, width: innerWidth, height: innerHeight, zoom };
const stop = number('stop', 2);
let steps = 0;
for (let i = 0; still && i < 30; i++) {
  for (const enemy of world.enemies) {
    Object.assign(enemy, { age: 10_000, facing: (number('turn', 90) * Math.PI) / 180 });
  }
  world.tick += 1;
  stage.draw(world, 1, view);
}
for (; !still && steps < number('steps', stop < 2 ? 900 : 120); steps++) {
  step(world, NO_INPUT);
  stage.draw(world, 1, view);
  if (world.enemies.some(({ warning }) => (warning?.share ?? 0) >= stop)) break;
}
if (query.has('hit')) {
  for (const enemy of world.enemies) enemy.sinceHit = 0;
  // Each step of it is drawn, so that its sparks are where they would be.
  for (let i = 0; i <= number('hit', 0); i++) {
    world.tick += 1;
    for (const enemy of world.enemies) enemy.sinceHit = i;
    stage.draw(world, 1, view);
  }
}
const [boss] = world.enemies;
if (query.has('fall') && world.run && boss) {
  boss.harm = 1e6;
  world.enemies.splice(0, 1);
  const { x, y, facing } = boss;
  // Past 1, it is over, and only the wreck is left.
  const whole = stepsIn(own.run.bossFallMs);
  const last = Math.round(number('fall', 0) * whole);
  for (let age = 0; age <= last; age++) {
    world.tick += 1;
    if (age <= whole) world.run.fall = { enemyId: boss.def.id, x, y, facing, age };
    else world.run.fall = null;
    // Every fourth step will do: only the sparks go by what was drawn before.
    if (age % 4 === 0 || age === last) stage.draw(world, 1, view);
  }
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
    const px = (x[i]! - eye.x) * zoom + innerWidth / 2;
    pen.arc(px, (y[i]! - eye.y) * zoom + innerHeight / 2, radius[i]! * zoom, 0, 7);
    pen.fill();
  }
}
console.log('steps', steps, 'shells', world.shells.length, 'cost', JSON.stringify(picture.cost()));
document.body.dataset.ready = '1';
