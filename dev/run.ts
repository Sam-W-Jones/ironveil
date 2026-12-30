import { tuning } from '../src/config/tuning';
import { loadBuiltInContent } from '../src/data/content';
import type { RoomKind } from '../src/data/schemas';
import { NO_INPUT } from '../src/sim/player';
import { visit } from '../src/sim/run';
import { currentRoom } from '../src/sim/runState';
import { createWorld, step } from '../src/sim/world';
import { FightStage } from '../src/stage/fightStage';
import { Picture } from '../src/stage/picture';
import { qualityFromQuery } from '../src/stage/quality';
import { putCrates } from './crates';

/**
 * One room of a run: ?sector= from 0, ?kind=start, fight, elite, bay or
 * boss, ?seed=, ?steps= to play, ?fight=0 to clear it first, ?x=, ?y= and
 * ?zoom= for the view, ?at=x,y to stand the mech somewhere, ?crates= for
 * made-up crates: see crates.ts. ?layout= gives the room that layout from
 * rooms.json, and ?turn=x, y or xy turns it, whatever its kind.
 */
const query = new URLSearchParams(location.search);
const number = (name: string, usual: number): number => Number(query.get(name) ?? usual);
const picture = new Picture(document.body, qualityFromQuery(query.get('quality')) ?? 'high');
picture.fit({ left: 0, top: 0, width: innerWidth, height: innerHeight });
const own = structuredClone(tuning);
const stage = new FightStage(picture, own);
const world = createWorld({
  seed: number('seed', 3),
  tuning: own,
  content: loadBuiltInContent(),
  invulnerable: true,
  mode: 'run',
});
const kind = (query.get('kind') ?? 'fight') as RoomKind;
const sector = number('sector', 0);
const layout = query.get('layout');
if (layout && world.run && visit(world, sector, 'start')) {
  const room = world.run.map.rooms.find((each) => each.kind === kind);
  const turn = query.get('turn') ?? '';
  // The map is read-only to the game, not to a page that only looks at a room.
  if (room)
    Object.assign(room, {
      templateId: layout,
      turn: { flipX: turn.includes('x'), flipY: turn.includes('y') },
    });
}
if (!visit(world, sector, kind)) console.error(`no ${kind} room there`);
if (query.get('fight') === '0' && world.run && currentRoom(world.run).encounterId) {
  world.run.phase = 'cleared';
  world.run.lift = world.room.lift ?? null;
}
const place = query.get('at')?.split(',').map(Number);
if (place) [world.player.x, world.player.y] = [place[0] ?? 0, place[1] ?? 0];
putCrates(world, query.get('crates'));
const start = performance.now();
stage.build(world);
console.log(`room in ${Math.round(performance.now() - start)} ms`);
const { width, height } = world.arena;
const zoom = number('zoom', Math.min(960 / width, 540 / height));
for (let i = 0; i < number('steps', 40); i++) {
  step(world, NO_INPUT);
  stage.draw(world, 1, {
    x: number('x', width / 2),
    y: number('y', height / 2),
    width: 960,
    height: 540,
    zoom,
  });
}
console.log('cost', picture.cost());
document.body.dataset.ready = '1';
