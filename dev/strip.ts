import { tuning } from '../src/config/tuning';
import { loadBuiltInContent } from '../src/data/content';
import { NO_INPUT, type PlayerInput } from '../src/sim/player';
import { createWorld, step } from '../src/sim/world';
import { FightStage } from '../src/stage/fightStage';
import { Picture } from '../src/stage/picture';
import { qualityFromQuery } from '../src/stage/quality';

/**
 * A few moments of a scripted fight side by side, to check movement in a
 * still picture. ?act=walk, strafe, dash, spawn or kill; ?build=; ?from= the
 * first step shown; ?every= steps between pictures; ?count= of them.
 */
const query = new URLSearchParams(location.search);
const number = (name: string, usual: number): number => Number(query.get(name) ?? usual);
const act = query.get('act') ?? 'walk';
const SIZE = 320;
const host = document.createElement('div');
host.style.cssText = `position:fixed;left:-9999px;width:${SIZE}px;height:${SIZE}px`;
document.body.append(host);
const picture = new Picture(host, qualityFromQuery(query.get('quality')) ?? 'medium');
picture.fit({ left: 0, top: 0, width: SIZE, height: SIZE });

const content = loadBuiltInContent();
const own = structuredClone(tuning);
if (act !== 'kill' && act !== 'spawn') own.enemies.count = 0;
// One that dies quickly, so that a kill is soon seen.
if (act === 'kill') for (const enemy of content.enemies.values()) enemy.health = 3;
const build = content.builds.get(query.get('build') ?? 'start')?.slots;
const world = createWorld({ seed: 3, tuning: own, content, invulnerable: true, build });
const stage = new FightStage(picture, own);
stage.build(world);

const first = number('from', 40);
const every = number('every', 5);
const count = number('count', 8);
const zoom = number('zoom', 2.6);

function input(i: number): PlayerInput {
  const { player } = world;
  const enemy = world.enemies[0];
  if (act === 'spawn') return NO_INPUT;
  if (act === 'kill') {
    return { ...NO_INPUT, aimAt: enemy ? { x: enemy.x, y: enemy.y } : null, fire: true };
  }
  const aimAt = { x: player.x + 200, y: act === 'strafe' ? player.y - 200 : player.y };
  return { ...NO_INPUT, moveX: 1, aimAt, dash: act === 'dash' && i === first + 2 };
}

let shown = 0;
let eye = { x: world.player.x, y: world.player.y };
for (let i = 0; shown < count && i < 6000; i++) {
  step(world, input(i));
  // A kill is shown from the moment something first dies.
  if (act === 'kill' && shown === 0 && world.tally.kills === 0) {
    const enemy = world.enemies[0];
    if (enemy) eye = { x: enemy.x, y: enemy.y };
    if (enemy && enemy.harm > 0) stage.draw(world, 1, { ...eye, width: SIZE, height: SIZE, zoom });
    continue;
  }
  const at = act === 'kill' ? eye : act === 'spawn' ? (world.enemies[0] ?? eye) : world.player;
  stage.draw(world, 1, { x: at.x, y: at.y - 14, width: SIZE, height: SIZE, zoom });
  const start = act === 'walk' || act === 'strafe' || act === 'dash' ? first : 0;
  if (i < start || (act === 'spawn' && world.enemies.length === 0)) continue;
  if ((i - start) % every !== 0) continue;
  const still = document.createElement('canvas');
  still.width = still.height = SIZE;
  still.getContext('2d')?.drawImage(picture.renderer.domElement, 0, 0, SIZE, SIZE);
  document.body.append(still);
  shown += 1;
}
document.body.dataset.ready = '1';
