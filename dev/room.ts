import { tuning } from '../src/config/tuning';
import { loadBuiltInContent } from '../src/data/content';
import { NO_INPUT } from '../src/sim/player';
import { dropPart } from '../src/sim/salvage';
import { createWorld, step } from '../src/sim/world';
import { FightStage } from '../src/stage/fightStage';
import { Picture } from '../src/stage/picture';
import { qualityFromQuery } from '../src/stage/quality';

/**
 * Draws the fight's stage alone, after a scripted stretch of play:
 * ?quality=, ?x=, ?y=, ?zoom= for the view, ?build= for the mech, ?steps=
 * for how long it has played, ?dash=1 to be dashing, ?floor=1 for a few
 * parts on the floor.
 */
const query = new URLSearchParams(location.search);
const number = (name: string, usual: number): number => Number(query.get(name) ?? usual);
const content = loadBuiltInContent();
const picture = new Picture(document.body, qualityFromQuery(query.get('quality')) ?? 'high');
picture.fit({ left: 0, top: 0, width: innerWidth, height: innerHeight });
const stage = new FightStage(picture, tuning);
const build = content.builds.get(query.get('build') ?? 'heavy')?.slots;
const world = createWorld({ seed: 3, tuning, content, invulnerable: true, build });
const start = performance.now();
stage.build(world);
console.log(`room in ${Math.round(performance.now() - start)} ms`);
if (query.get('floor')) {
  [...content.parts.keys()].forEach((id, i) =>
    dropPart(
      world.floor,
      id,
      { x: 460 + (i % 5) * 90, y: 440 + Math.floor(i / 5) * 70 },
      i === 3,
      tuning.salvage,
    ),
  );
}
const steps = number('steps', 150);
const frame = (): void => {
  const { x, y } =
    query.get('look') === 'enemy' ? (world.enemies[0] ?? world.player) : world.player;
  const at = { x: number('x', x), y: number('y', y) };
  stage.draw(world, 1, { ...at, width: 960, height: 540, zoom: number('zoom', 1) });
};
for (let i = 0; i < steps; i++) {
  const dash = query.get('dash') === '1' && i === steps - 6;
  const target = world.enemies[0] ?? { x: 640, y: 200 };
  const fire = i % 40 > 10;
  step(world, {
    ...NO_INPUT,
    moveX: 0.8,
    moveY: i < 40 ? -0.6 : 0,
    aimAt: { x: target.x, y: target.y },
    fire,
    dash,
  });
  if (i === 0 || i > steps - 30) frame();
}
console.log(`first frames in ${Math.round(performance.now() - start)} ms`, picture.cost());
document.body.dataset.ready = '1';
