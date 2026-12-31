import type { Point } from '../data/schemas';
import type { MechStats } from './build';
import { makerOf, removeBullet, setMaker } from './bullets';
import { flare } from './gear';
import { isOverheated } from './heat';
import { hitScale } from './hitScale';
import { fireVolley } from './patterns';
import { GEAR_SLOTS, type GearSlot } from './slots';
import type { World } from './world';

/** Discus: a strike with the shield raised throws the shield at what it hit, and the shield comes back to you. */

const DISC = 'disc';

/** `by` is the arm that struck, and `at` what it hit. */
export function throwDisc(world: World, stats: MechStats, by: GearSlot, at: Point): void {
  const { player, content, playerBullets, arena, rng } = world;
  if (player.gear.disc !== null) return;
  const { guns, heat } = player.weapon;
  // A pile driver strikes in the step you let go, which is when the shield comes down.
  const arm = stats.guns[by];
  const letGo = arm?.pile !== undefined && !arm.auto && !isOverheated(heat);
  const slot = GEAR_SLOTS.find(
    (each) => stats.guns[each]?.shield?.throws && (guns[each].up || letGo),
  );
  if (slot === undefined) return;
  const pattern = content.patterns.get(stats.guns[slot]!.shield!.throws!.patternId);
  if (!pattern) return;
  const { x, y } = player;
  const facing = Math.atan2(at.y - y, at.x - x);
  setMaker(playerBullets, DISC);
  const muzzle = { x, y, facing, reach: 0, target: at, hard: hitScale(player, stats) };
  fireVolley(pattern, 0, pattern.damage, muzzle, playerBullets, arena, rng, null);
  setMaker(playerBullets, null);
  player.gear.disc = slot;
  guns[slot].up = false;
  flare(world, 'throw', player, 1, facing);
}

/** The place of the thrown shield among your bullets, or -1. */
export function discIn({ playerBullets }: Pick<World, 'playerBullets'>): number {
  for (let i = 0; i < playerBullets.count; i++) if (makerOf(playerBullets, i) === DISC) return i;
  return -1;
}

/** Turns a shield on its way back to where you are now, and catches it. One that is gone is back on your arm. */
export function stepDisc(world: World): void {
  const { player, playerBullets: store, tuning } = world;
  const { gear } = player;
  if (gear.disc === null) return;
  const i = discIn(world);
  if (i < 0) {
    gear.disc = null;
    return;
  }
  if (store.returns[i] !== 0) return;
  const [dx, dy] = [player.x - store.x[i], player.y - store.y[i]];
  const gap = Math.hypot(dx, dy);
  if (gap < store.radius[i] + tuning.player.bodyRadius) {
    removeBullet(store, i);
    gear.disc = null;
    flare(world, 'catch', player);
    return;
  }
  const speed = Math.max(Math.hypot(store.vx[i], store.vy[i]), BACK * tuning.together.discBack);
  store.vx[i] = (dx / gap) * speed;
  store.vy[i] = (dy / gap) * speed;
  // It comes to you, so nothing it would have stopped at does.
  store.hollow[i] = 1;
  store.range[i] = Infinity;
}

/** How far a shield flies back in a step, before the tuning has its say. */
const BACK = 9;
