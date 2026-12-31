import { defaultTuning } from '../../src/config/tuning';
import type { Content } from '../../src/data/content';
import { loadBuiltInContent } from '../../src/data/content';
import { offlineSlots, repairAll } from '../../src/sim/armour';
import { bodyFits } from '../../src/sim/body';
import type { Build } from '../../src/sim/build';
import { spawnBullet } from '../../src/sim/bullets';
import { healthOf } from '../../src/sim/enemies';
import type { Enemy } from '../../src/sim/enemy';
import { dashShare } from '../../src/sim/dash';
import { isLifted } from '../../src/sim/lift';
import { NO_INPUT, type PlayerInput } from '../../src/sim/player';
import { visit } from '../../src/sim/run';
import { resumeRun, takeSnapshot, type RunSnapshot } from '../../src/sim/snapshot';
import { createWorld, statsOf, step, type World } from '../../src/sim/world';
import { openRoom } from './foes';
import { checkSound, inputOf, isEmpty, stateOf } from './oddPlay';
import type { Machine } from './pairTable';
import { RunBot } from './runBot';
import { addTarget } from './shootingRange';

/**
 * About a minute with one machine of the pairs test: fights of a run played by
 * the bot, a save made and gone on from, and two tries in an open room, of what
 * it can hurt and what can hurt it.
 */

export interface Trial {
  /** What it did to targets that stand still, in damage. */
  harm: number;
  /** How often it was hit by a spray from all round: with the trigger held, and with every key but that. */
  hitsFiring: number;
  hitsMoving: number;
  /** Everything found wrong, in words. */
  readonly wrong: string[];
  /** The slowest steps of the fights in milliseconds, slowest first, and the mean of them all: 0 with no clock. */
  slowest: readonly number[];
  mean: number;
}

/** Seconds of each part of a trial. */
export interface TrialLengths {
  readonly fight: number;
  readonly goesOn: number;
  readonly open: number;
}

type Clock = () => number;

export const FULL: TrialLengths = { fight: 40, goesOn: 5, open: 6 };

/** A body may be in a wall for as long as it takes to be put out of it, in steps, or a dash to go through it. */
const WALL_STEPS = 12;

export function tryOut(
  machine: Machine,
  nth: number,
  lengths: TrialLengths,
  now: Clock = () => 0,
): Trial {
  const trial: Trial = {
    ...{ harm: 0, hitsFiring: 0, hitsMoving: 0, wrong: [], slowest: [], mean: 0 },
  };
  const note = (what: string, does: () => void): void => {
    try {
      does();
    } catch (error) {
      trial.wrong.push(`${what}: ${error instanceof Error ? error.message : String(error)}`);
    }
  };
  note('in a fight', () => {
    const world = fight(machine, nth, lengths.fight, trial, now);
    note('from a save', () => goOn(world, lengths.goesOn));
  });
  note('at targets', () => (trial.harm = harmDone(machine.build, lengths.open)));
  note('standing', () => (trial.hitsFiring = hitsTaken(machine.build, lengths.open, true)));
  note('moving', () => (trial.hitsMoving = hitsTaken(machine.build, lengths.open, false)));
  if (trial.harm === 0) trial.wrong.push('it cannot hurt anything');
  if (trial.hitsFiring + trial.hitsMoving === 0) trial.wrong.push('nothing can hurt it');
  return trial;
}

/** With an arm in each hand, so that the bot, which keeps its distance, always has something to shoot. */
function armed(build: Build, content: Content): Build {
  const { rightArm } = build;
  if (rightArm !== null || content.parts.get(build.core)?.id === 'unison-frame') return build;
  return { ...build, rightArm: 'autocannon' };
}

/** A run with it, at the door of one of the first fights of a sector: which one goes by `nth`. */
function inRun(build: Build, nth: number): World {
  const content = loadBuiltInContent();
  const world = createWorld({
    ...{ tuning: defaultTuning(), content, seed: 100 + nth, mode: 'run' },
    build: armed(build, content),
  });
  if (!visit(world, nth % 3, 'fight', nth % 2)) throw new Error('no such room');
  return world;
}

/**
 * The bot's fights, and the same again from its keys, which must come out the
 * same. Each step is timed in both, and the quicker counts: what else the
 * machine has to do does not slow the same step twice.
 */
function fight(machine: Machine, nth: number, seconds: number, trial: Trial, now: Clock): World {
  const world = inRun(machine.build, nth);
  const bot = new RunBot(world);
  const walls = new Walls();
  const keys: PlayerInput[] = [];
  const times: number[] = [];
  for (let k = 0; k < 60 * seconds && !world.run!.ended; k++) {
    const input = structuredClone(inputOf(bot, world));
    keys.push(input);
    times.push(stepOn(world, input, now));
    checkSound(world);
    walls.check(world);
  }
  const again = inRun(machine.build, nth);
  keys.forEach((input, k) => (times[k] = Math.min(times[k], stepOn(again, input, now))));
  if (stateOf(again) !== stateOf(world)) throw new Error('its keys do not play it again');
  trial.mean = times.reduce((sum, time) => sum + time, 0) / times.length;
  trial.slowest = times.sort((a, b) => b - a).slice(0, 5);
  return world;
}

/** Takes a step and says how long it took. What a hit breaks is part of it, but the mech is to last. */
function stepOn(world: World, input: PlayerInput, now: Clock): number {
  const began = now();
  step(world, input);
  const took = now() - began;
  if (offlineSlots(world.player.armour).length > 2) repairAll(world.player.armour);
  return took;
}

/** Watches for a body that stays inside a wall, or a part on the floor where nothing can reach it. */
class Walls {
  private readonly inside = new Map<number, number>();

  check(world: World): void {
    const { player, enemies, arena, floor, run } = world;
    if (run?.transition || world.refit) return;
    const stats = statsOf(world);
    const slips = player.dash.reach !== null && dashShare(player.dash, stats.dash) > 0;
    const passes = slips || isLifted(player);
    if (!passes) this.body('the mech', -1, player, stats.player.bodyRadius, world);
    for (const { def, id, x, y } of enemies) {
      if (!def.flies) this.body(`the ${def.id}`, id, { x, y }, def.radius, world);
    }
    for (const { partId, x, y } of floor.items) {
      if (!bodyFits({ x, y }, 1, arena)) throw new Error(`a ${partId} is in a wall`);
    }
  }

  private body(name: string, id: number, at: { x: number; y: number }, r: number, w: World): void {
    const steps = bodyFits({ x: at.x, y: at.y }, r - 1, w.arena)
      ? 0
      : (this.inside.get(id) ?? 0) + 1;
    this.inside.set(id, steps);
    if (steps > WALL_STEPS) throw new Error(`${name} stays in a wall`);
  }
}

/** Wins the room, does all that it can in the quiet after, saves, and plays on beside the run it left. */
function goOn(world: World, seconds: number): void {
  world.invulnerable = true;
  repairAll(world.player.armour);
  const bot = new RunBot(world);
  const run = world.run!;
  // On the way into a room it is calm too, but only until the doors lock.
  const quiet = (): boolean => run.phase !== 'arriving' && takeSnapshot(world) !== null;
  for (let k = 0; k < 6000 && !quiet(); k++) {
    for (const enemy of world.enemies) enemy.harm = healthOf(enemy);
    step(world, run.phase === 'fighting' ? NO_INPUT : inputOf(bot, world));
  }
  const { x, y } = world.player;
  const busy = { ...NO_INPUT, moveX: 1, aimAt: { x: x + 200, y: y - 60 } };
  for (let k = 0; k < 14; k++) {
    step(world, { ...busy, fire: k < 4, dash: k === 5, ability: k === 6 });
  }
  for (let k = 0; k < 1200 && !(isEmpty(world) && takeSnapshot(world)); k++) {
    step(world, { ...busy, moveX: 0 });
  }
  const saved = takeSnapshot(world);
  if (!saved) throw new Error('it could not be saved');
  const read = JSON.parse(JSON.stringify(saved)) as RunSnapshot;
  const options = { tuning: defaultTuning(), content: loadBuiltInContent(), invulnerable: true };
  const again = resumeRun(options, read);
  for (let k = 0; k < 60 * seconds; k++) {
    const input = {
      ...{ ...NO_INPUT, moveX: Math.sin(k / 40), moveY: Math.cos(k / 25) },
      ...{ aimAt: { x: 300 + k, y: 200 }, fire: k % 90 < 50, dash: k % 70 === 0 },
      ability: k % 100 === 0,
    };
    for (const each of [world, again]) step(each, input);
  }
  if (stateOf(again) !== stateOf(world)) throw new Error('it did not go on the same');
}

function inTheOpen(build: Build): World {
  const world = openRoom({ you: { x: 600, y: 450 } });
  Object.assign(world.player.build, build);
  return world;
}

/** Everything it does, for some seconds, at targets that stand about it near and far and now and then fire back. */
function harmDone(build: Build, seconds: number): number {
  const world = inTheOpen(build);
  const targets = [45, 80, 130, 200, 300].map((far, k) =>
    addTarget(world, far, 1e6, k % 2 === 0 ? 0 : 12),
  );
  for (let k = 0; k < 60 * seconds; k++) {
    const { x, y } = world.player;
    // Always at one that is a middling way off, as it may have changed places with you.
    const off = ({ x: tx, y: ty }: Enemy): number => Math.abs(Math.hypot(tx - x, ty - y) - 130);
    const aimAt = targets.reduce((best, each) => (off(each) < off(best) ? each : best));
    if (k % 30 === 0) spawnBullet(world.enemyBullets, x + 160, y, Math.PI, 260, 4);
    step(world, {
      ...{ ...NO_INPUT, aimAt: { x: aimAt.x, y: aimAt.y }, fire: k % 70 !== 0 },
      ...{ dash: k % 150 === 100, moveX: k % 150 >= 100 && k % 150 < 125 ? 1 : 0 },
      ability: k % 100 === 20,
    });
    checkSound(world);
  }
  return targets.reduce((sum, { harm }) => sum + harm, 0);
}

/** Hits by a spray closing in from all round, thick enough to have no way out, with the parts put right after each. */
function hitsTaken(build: Build, seconds: number, firing: boolean): number {
  const world = inTheOpen(build);
  world.invulnerable = false;
  const { tally } = world;
  const taken = (): number => tally.playerHits + tally.guardBroken + tally.aegisBroken;
  for (let k = 0; k < 60 * seconds; k++) {
    const { x, y } = world.player;
    for (let ray = 0; k % 10 === 0 && ray < 8; ray++) {
      const from = k * 2.4 + (ray * Math.PI) / 4;
      const at = { x: x + 170 * Math.cos(from), y: y + 170 * Math.sin(from) };
      spawnBullet(world.enemyBullets, at.x, at.y, from + Math.PI, 260, 5);
    }
    step(world, firing ? { ...NO_INPUT, aimAt: { x: x + 200, y }, fire: true } : dodging(k, x, y));
    repairAll(world.player.armour);
  }
  return taken();
}

const dodging = (k: number, x: number, y: number): PlayerInput => ({
  ...NO_INPUT,
  ...{ moveX: Math.sin(k / 30), moveY: Math.cos(k / 30), aimAt: { x: x + 200, y } },
  ...{ dash: k % 10 < 5, ability: k % 10 === 0 },
});
