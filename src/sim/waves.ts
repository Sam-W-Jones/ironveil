import type { EncounterDef, WaveDef } from '../data/schemas';
import type { Enemy, EnemyContext } from './enemy';
import { addEnemy, type Spawner } from './spawning';
import { stepsIn } from './time';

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
