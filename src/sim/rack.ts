import type { BackPart, PatternDef } from '../data/schemas';
import type { MechStats } from './build';
import type { BulletStore } from './bullets';
import { setMaker } from './bullets';
import { flare, nearestTo } from './gear';
import { hitScale } from './hitScale';
import { armMount } from './mounts';
import { singleShot, fireVolley, type Muzzle } from './patterns';
import { GEAR_SLOTS, type GearSlot } from './slots';
import { isTarget } from './enemy';
import { stepsIn } from './time';
import type { GunSettings } from './weapon';
import { backAs, servedBy } from './worn';
import type { World } from './world';

/**
 * The missile rack. Missile arms fire faster while it has rounds (armed.ts),
 * and two of every three volleys come over your shoulders from its cells. It
 * fills again only once you have held your fire for a moment. Without a missile arm it
 * launches slow ones by itself.
 */

type Rack = Extract<BackPart, { behaviour: 'rack' }>;

/** How many rounds a rack holds now. */
export const roundsIn = ({ player }: Pick<World, 'player'>, slot: GearSlot, part: Rack): number =>
  player.backs[slot].gear.rounds ?? part.rounds;

/** Whether your fire has been held for long enough for it to fill. Never in the gaps between taps, or they would fire it faster than it empties. */
export const isFilling = ({ player }: Pick<World, 'player'>, part: Rack): boolean =>
  player.gear.free > stepsIn(part.restMs);

/** Where the next missile leaves a rack from: each side in turn, turned out over that shoulder. */
export function rackMuzzle(
  { player, tuning }: Pick<World, 'player' | 'tuning'>,
  slot: GearSlot,
  target: Muzzle['target'],
): Muzzle {
  const { launched } = player.backs[slot].gear;
  const side = launched % 2 === 0 ? -1 : 1;
  const { rackSpread, rackFan } = tuning.together;
  const at = armMount(player, slot, tuning.arms);
  const x = at.x - side * rackSpread * Math.sin(player.aim);
  const y = at.y + side * rackSpread * Math.cos(player.aim);
  return { x, y, facing: player.aim + (side * rackFan * Math.PI) / 180, reach: 0, target };
}

/** Of a missile arm's volleys, a rack throws two in three. The first of each three is the arm's own. */
export function fedMuzzle(
  world: World,
  muzzle: Muzzle,
  { now }: GunSettings,
  volleys: number,
): Muzzle {
  if (now?.fed === undefined || volleys % 3 === 0) return muzzle;
  return { ...muzzle, ...rackMuzzle(world, now.fed, muzzle.target) };
}

/**
 * What follows when a missile arm has fired with the rack in `slot` feeding it:
 * that many rounds are gone, and of all it fired, from place `begins` among your
 * bullets on, every other one may go after enemy bullets.
 */
export function launchFrom(
  world: World,
  slot: GearSlot,
  stats: MechStats,
  begins: number,
  rounds: number,
  muzzle: Muzzle,
): void {
  const part = backAs(stats, slot, 'rack');
  if (!part) return;
  const { gear } = world.player.backs[slot];
  sendDecoys(world.playerBullets, begins, part, gear.launched);
  gear.rounds = Math.max(0, roundsIn(world, slot, part) - rounds);
  gear.launched += 1;
  flare(world, 'launch', muzzle, 1, muzzle.facing);
}

/** Of the missiles from place `from` on, sends every other one after enemy bullets, if the rack does that. */
function sendDecoys(store: BulletStore, from: number, { decoys }: Rack, launched: number): void {
  if (!decoys) return;
  for (let i = from; i < store.count; i++) {
    if ((launched + i - from) % 2 === 0) continue;
    store.seeks[i] = -1;
    store.eats[i] = decoys.eats;
    store.homing[i] = (decoys.homing * Math.PI) / 180 / 60;
    store.radius[i] = DECOY_RADIUS;
  }
}

/** A missile that hunts bullets is a little wider, or it would pass them by. */
const DECOY_RADIUS = 9;

/** Fires one round of a pattern from a rack. */
function launch(
  world: World,
  slot: GearSlot,
  part: Rack,
  shot: PatternDef,
  at: Muzzle,
  stats: MechStats,
): void {
  const { playerBullets, arena, rng, player } = world;
  const { gear } = player.backs[slot];
  const from = playerBullets.count;
  const muzzle = { ...at, hard: hitScale(player, stats) };
  setMaker(playerBullets, slot);
  fireVolley(shot, 0, shot.damage, muzzle, playerBullets, arena, rng, null);
  setMaker(playerBullets, null);
  sendDecoys(playerBullets, from, part, gear.launched);
  gear.launched += 1;
  flare(world, 'launch', muzzle, 1, muzzle.facing);
}

/** Runs the racks for one step: the reload, the salvo and the lone missile. */
export function stepRacks(world: World, pressed: boolean, up: boolean, stats: MechStats): void {
  const { player, content, enemies, tuning } = world;
  for (const slot of GEAR_SLOTS) {
    const part = backAs(stats, slot, 'rack');
    if (!part) continue;
    const { gear } = player.backs[slot];
    const arms = servedBy(part, stats);
    let rounds = roundsIn(world, slot, part);
    if ((isFilling(world, part) || !up) && gear.salvo === 0 && rounds < part.rounds) {
      rounds = Math.min(part.rounds, rounds + part.rounds / stepsIn(part.reloadMs));
      if (rounds === part.rounds) flare(world, 'loaded', player);
    }
    gear.rounds = rounds;
    if (!up) continue;
    const arm = arms.length > 0 ? stats.guns[arms[0]] : null;
    const lone = content.patterns.get(part.lone.patternId)!;
    const own = content.patterns.get(arm?.patternId ?? '') ?? lone;
    if (part.ripple && pressed && rounds >= 1 && gear.salvo === 0) {
      gear.salvo = Math.floor(rounds);
      gear.rounds = 0;
      flare(world, 'loaded', player);
    }
    for (let k = 0; part.ripple && k < part.ripple.perStep && gear.salvo > 0; k++) {
      const muzzle = rackMuzzle(world, slot, player.gear.aimAt);
      const { arcDeg } = part.ripple;
      const across = ((gear.launched % part.rounds) / part.rounds - 0.5) * arcDeg;
      const facing = player.aim + (across * Math.PI) / 180;
      launch(world, slot, part, singleShot(own), { ...muzzle, facing }, stats);
      gear.salvo -= 1;
    }
    if (arms.length > 0) continue;
    gear.wait = Math.max(0, gear.wait - 1);
    if (gear.wait > 0) continue;
    const foes = enemies.filter((enemy) => isTarget(enemy, tuning.enemies));
    if (!nearestTo(foes, player, part.lone.range)) continue;
    gear.wait = Math.ceil(stepsIn(part.lone.everyMs));
    launch(world, slot, part, lone, rackMuzzle(world, slot, player.gear.aimAt), stats);
  }
}
