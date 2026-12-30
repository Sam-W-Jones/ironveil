import type { EncounterDef, WaveDef } from '../data/schemas';
import type { Enemy, EnemyContext } from './enemy';
import type { Rng } from './rng';
import { addEnemy, type Spawner } from './spawning';
import { stepsIn } from './time';
import { MAX_KINDS } from './limits';

/** An enemy on its way in. */
export interface Due {
  /** Its type, in enemies.json. */
  readonly enemyId: string;
  /** What makes it an elite: a trait's id, or 'any'. Left out for a plain one. */
  readonly elite?: string;
}

/**
 * Runs a room's fight (plan, Phase 3, decision 5). Its waves come one after
 * another: the next when few enough enemies are left in the room, or after a
 * set time. The enemies of a wave appear together, warm up together, and
 * never appear near you, as in the sandbox (see spawning.ts).
 */
export interface Waves {
  /** The fight under way, or null when there is none. */
  encounter: EncounterDef | null;
  /** How many of its waves have come. */
  sent: number;
  /** Steps since the last wave came: 0 in the step it did. */
  age: number;
  /** Enemies that are due but have found no spot yet. */
  readonly waiting: Due[];
}

export function createWaves(): Waves {
  return { encounter: null, sent: 0, age: 0, waiting: [] };
}

/**
 * A fight as it will be, from what encounters.json allows: which types come
 * and how many of each. `longer` gives it one wave more, for a cache.
 */
export function drawFight(
  encounter: EncounterDef,
  rng: Rng,
  longer: boolean,
  late?: LateElite,
): EncounterDef {
  const fight = drawWaves(encounter, rng, longer);
  return late ? { ...fight, waves: crown(fight.waves, late) } : fight;
}

/** What makes the last wave of a fight hold an elite (threat level 1). */
export interface LateElite {
  /** Chooses which of its enemies. A generator of its own, so no other draw moves. */
  readonly rng: Rng;
  /** Whether a kind of enemy can be an elite. */
  readonly canBe: (enemyId: string) => boolean;
}

/**
 * Turns one enemy of the last wave into an elite of any trait, or if none of
 * its kinds can be one, of the wave before. A wave that already holds one is
 * left as it is. The elite is one of its entry, split off from the rest.
 */
function crown(waves: readonly WaveDef[], { rng, canBe }: LateElite): WaveDef[] {
  const result = [...waves];
  for (let w = result.length - 1; w >= Math.max(0, result.length - 2); w--) {
    const { enemies } = result[w];
    if (enemies.some(({ elite }) => elite !== undefined)) break;
    const fit = enemies.flatMap((entry, i) => (canBe(entry.enemyId) ? [i] : []));
    if (fit.length === 0) continue;
    const at = fit[rng.int(0, fit.length - 1)];
    const entry = enemies[at];
    const one = { ...entry, count: 1, elite: 'any' };
    const rest = entry.count > 1 ? [{ ...entry, count: entry.count - 1 }, one] : [one];
    result[w] = {
      ...result[w],
      enemies: [...enemies.slice(0, at), ...rest, ...enemies.slice(at + 1)],
    };
    break;
  }
  return result;
}

function drawWaves(encounter: EncounterDef, rng: Rng, longer: boolean): EncounterDef {
  const drawn = encounter.waves.map((wave) => drawWave(wave, rng));
  if (!longer) return { ...encounter, waves: drawn };
  // Its last wave comes again, drawn afresh, once the first of the two is nearly gone.
  const last = drawn[drawn.length - 1];
  const template = encounter.waves[encounter.waves.length - 1];
  const total = last.enemies.reduce((sum, { count }) => sum + count, 0);
  const kindsOf = (wave: WaveDef): string[] => wave.enemies.map(({ enemyId }) => enemyId);
  // The two may stand together, so draw again until they show no more kinds than a room may hold.
  let again = drawWave(template, rng);
  for (
    let tries = 0;
    tries < MAX_REDRAWS && mixed(kindsOf(last), kindsOf(again)) > MAX_KINDS;
    tries++
  ) {
    again = drawWave(template, rng);
  }
  // Failing that, the second waits for the first to be gone.
  const together = mixed(kindsOf(last), kindsOf(again)) <= MAX_KINDS;
  const nextWhenLeft = together && total > 1 ? 1 : 0;
  return { ...encounter, waves: [...drawn.slice(0, -1), { ...last, nextWhenLeft }, again] };
}

/** How many kinds there are among these. */
const mixed = (a: readonly string[], b: readonly string[]): number => new Set([...a, ...b]).size;

/** How often a cache's second last wave is drawn again if it mixes too many kinds with the first. */
const MAX_REDRAWS = 8;

/** One wave with its choices made. It draws twice for each entry, whatever the entry leaves open. */
function drawWave(wave: WaveDef, rng: Rng): WaveDef {
  const enemies = wave.enemies.map(({ enemyId, or = [], count, upTo = count, elite }) => {
    const types = [enemyId, ...or];
    return {
      enemyId: types[rng.int(0, types.length - 1)],
      count: rng.int(count, upTo),
      elite,
    };
  });
  return { ...wave, enemies };
}

/** Starts a fight, or with null, clears the last one away. Its first wave comes in the next stepWaves. */
export function startWaves(waves: Waves, encounter: EncounterDef | null): void {
  waves.encounter = encounter;
  waves.sent = 0;
  waves.age = 0;
  waves.waiting.length = 0;
}

/**
 * Brings in whatever is due this step. Returns true once every wave has come
 * and no enemy is left: the fight is won.
 */
export function stepWaves(
  waves: Waves,
  spawner: Spawner,
  enemies: Enemy[],
  context: EnemyContext,
): boolean {
  const { encounter, waiting } = waves;
  if (!encounter) return false;
  waves.age += 1;
  const left = enemies.length + waiting.length;
  if (waves.sent < encounter.waves.length) {
    if (waves.sent === 0 || isNextDue(encounter.waves[waves.sent - 1], left, waves.age)) {
      for (const { enemyId, count, elite } of encounter.waves[waves.sent].enemies) {
        for (let n = 0; n < count; n++) waiting.push({ enemyId, elite });
      }
      waves.sent += 1;
      waves.age = 0;
    }
  } else if (left === 0) {
    return true;
  }
  // One that finds no spot, as in a crowded room, tries again next step.
  while (waiting.length > 0) {
    const { enemyId, elite } = waiting[0];
    if (!addEnemy(spawner, enemyId, enemies, context, elite)) break;
    waiting.shift();
  }
  return false;
}

/** Whether the wave after `wave` comes now, with `left` enemies in the room, `age` steps after it came. */
function isNextDue({ nextWhenLeft = 0, nextAfterMs }: WaveDef, left: number, age: number): boolean {
  return left <= nextWhenLeft || (nextAfterMs !== undefined && age >= stepsIn(nextAfterMs));
}
