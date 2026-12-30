import { defaultTuning } from '../../src/config/tuning';
import { loadBuiltInContent, type Content } from '../../src/data/content';
import type { EncounterDef } from '../../src/data/schemas';
import type { Build } from '../../src/sim/build';
import { repairAll } from '../../src/sim/armour';
import { visit } from '../../src/sim/run';
import { STEPS_PER_SECOND } from '../../src/sim/time';
import { createWorld, step } from '../../src/sim/world';
import { RunBot } from '../unit/runBot';

/**
 * Plays one fight with the run bot, over and over, to see how hard it is
 * (plan, Phase 8, task 2). The bot keeps its distance and never dashes, so
 * what it says is how fights rank, not how a person fares. Used by
 * tests/balance/fights.ts.
 */

/** What the bot plays with in each sector: the starting build, then what a run has found by then. */
export const SECTOR_BUILDS: readonly Build[] = [
  {
    core: 'fission-core',
    legs: 'biped-legs',
    leftArm: 'autocannon',
    rightArm: null,
    head: null,
    back: null,
  },
  {
    core: 'fission-core',
    legs: 'biped-legs',
    leftArm: 'autocannon',
    rightArm: 'scattergun',
    head: null,
    back: 'pulse',
  },
  {
    core: 'bastion-core',
    legs: 'biped-legs',
    leftArm: 'rotary-cannon',
    rightArm: 'scattergun',
    head: 'scanner',
    back: 'pulse',
  },
];

export interface FightResult {
  /** From its first wave to its last kill. */
  readonly seconds: number;
  /** Hits on the mech. Its armour is mended every step, so it is never put out of the fight. */
  readonly hits: number;
  /** Whether it ran out of time. */
  readonly timedOut: boolean;
}

/** The longest a fight may go on, in seconds. */
const LIMIT = 150;

/**
 * Plays `fight` in a fight room of a sector's map for this seed, with the
 * encounter put in place of the room's own, so exactly what it names comes.
 */
export function playFight(
  content: Content,
  sector: number,
  fight: EncounterDef,
  seed: number,
): FightResult {
  const world = createWorld({
    seed,
    tuning: defaultTuning(),
    content,
    mode: 'run',
    build: { ...SECTOR_BUILDS[sector] },
  });
  const run = world.run!;
  visit(world, sector, 'fight');
  const room = run.map.rooms[run.roomId] as { encounterId: string | null; prize: string | null };
  (content.encounters as Map<string, EncounterDef>).set(fight.id, fight);
  room.encounterId = fight.id;
  room.prize = null;
  const bot = new RunBot(world);
  let began = -1;
  const hits0 = world.tally.playerHits;
  for (let i = 0; i < (LIMIT + 10) * STEPS_PER_SECOND; i++) {
    if (run.phase === 'fighting') began = began < 0 ? i : began;
    else if (began >= 0) break;
    if (began >= 0 && (i - began) / STEPS_PER_SECOND > LIMIT) {
      return { seconds: LIMIT, hits: world.tally.playerHits - hits0, timedOut: true };
    }
    step(world, bot.input());
    repairAll(world.player.armour);
  }
  return {
    seconds: (world.tick - Math.max(0, began)) / STEPS_PER_SECOND,
    hits: world.tally.playerHits - hits0,
    timedOut: false,
  };
}

export { loadBuiltInContent };
