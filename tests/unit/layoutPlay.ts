import { defaultTuning } from '../../src/config/tuning';
import { content, TURNS } from './layoutKit';
import type { Turn } from '../../src/sim/map';
import { visit } from '../../src/sim/run';
import { isClear } from '../../src/sim/sight';
import { STEPS_PER_SECOND } from '../../src/sim/time';
import { createWorld, step, type World } from '../../src/sim/world';
import { RunBot } from './runBot';
import { setLoot } from './runWorlds';

/** The run bot in one layout (plan, Phase 9): one fight, in a room made to have the layout, turned as asked. */

export interface LayoutFight {
  readonly layoutId: string;
  readonly turn: Turn;
  readonly encounterId: string;
  readonly cleared: boolean;
  /** Whether the bot was put down. */
  readonly died: boolean;
  /** From the first wave to the last kill, or to the limit. */
  readonly seconds: number;
  /** Hits the mech took. */
  readonly hits: number;
  /** The longest a live enemy that walks stayed within a few pixels of one spot, in seconds. */
  readonly enemyStill: number;
  /** Which kind of enemy that was, or an empty string. */
  readonly enemyStillId: string;
  /** The longest the mech did. */
  readonly botStill: number;
  /** The longest a live enemy that walks stood in one spot with no clear line to you, in seconds. */
  readonly enemyBlind: number;
  /** Which kind of enemy that was, or an empty string. */
  readonly enemyBlindId: string;
}

/** The sector whose list has this layout. */
export const sectorOf = (layoutId: string): number =>
  content.sectors.findIndex(({ rooms }) => rooms.includes(layoutId));

/** The fights a sector's plain rooms have, those of the grades the bot is meant to beat first. */
export const fightsOf = (sector: number, count: number): string[] => {
  const ids = content.sectors[sector]!.encounters.fight;
  const byGrade = [...ids].sort(
    (a, b) => (content.encounters.get(a)?.grade ?? 1) - (content.encounters.get(b)?.grade ?? 1),
  );
  // Spread over the list, from the easiest toward the hardest.
  return Array.from(
    { length: count },
    (_, i) => byGrade[Math.floor((i * byGrade.length) / count)]!,
  );
};

/** How far a body may wander in a second and still count as standing in one place. */
const STILL = 4;

export function playLayout(
  layoutId: string,
  turn: Turn,
  encounterId: string,
  seed: number,
  {
    invulnerable = false,
    limit = 150,
    watch,
  }: { invulnerable?: boolean; limit?: number; watch?: (world: World, steps: number) => void } = {},
): LayoutFight {
  const world = createWorld({
    seed,
    tuning: defaultTuning(),
    content: structuredClone(content),
    mode: 'run',
    invulnerable,
  });
  setLoot(world, 0);
  const run = world.run!;
  const sector = Math.max(0, sectorOf(layoutId));
  visit(world, sector, 'start');
  // The map is the run's own, so the room is made over before it is entered.
  const room = run.map.rooms.find(({ kind }) => kind === 'fight') as unknown as {
    templateId: string;
    turn: Turn;
    encounterId: string;
  };
  Object.assign(room, { templateId: layoutId, turn, encounterId });
  visit(world, sector, 'fight');
  const bot = new RunBot(world);
  const hits = world.tally.playerHits;
  let began: number | null = null;
  let steps = 0;
  const marks = new Map<unknown, { x: number; y: number; at: number }>();
  let enemyStill = 0;
  let enemyStillId = '';
  let botStill = 0;
  let enemyBlind = 0;
  let enemyBlindId = '';
  const blindMarks = new Map<unknown, { x: number; y: number; at: number }>();
  const track = (
    key: unknown,
    x: number,
    y: number,
    walks: boolean,
    own: 'enemy' | 'bot',
    id = '',
  ): void => {
    const mark = marks.get(key);
    if (!mark || Math.hypot(x - mark.x, y - mark.y) > STILL) {
      marks.set(key, { x, y, at: steps });
      return;
    }
    if (!walks) return;
    const still = (steps - mark.at) / STEPS_PER_SECOND;
    if (own === 'enemy' && still > enemyStill) {
      enemyStill = still;
      enemyStillId = id;
    }
    if (own === 'enemy') return;
    botStill = Math.max(botStill, still);
  };
  while (steps < limit * STEPS_PER_SECOND * 2 && !run.ended) {
    step(world, bot.input());
    steps += 1;
    if (run.phase === 'fighting') began ??= steps;
    if (run.phase === 'cleared') break;
    if (began !== null && steps - began > limit * STEPS_PER_SECOND) break;
    if (run.phase === 'fighting' && steps % 30 === 0) {
      watch?.(world, steps);
      for (const enemy of world.enemies) {
        track(enemy, enemy.x, enemy.y, enemy.def.moveSpeed > 0, 'enemy', enemy.def.id);
      }
      for (const enemy of world.enemies) {
        const mark = blindMarks.get(enemy);
        const sees = isClear(enemy, world.player, world.tuning.enemies.sightRadius, world.arena);
        if (!mark || sees || Math.hypot(enemy.x - mark.x, enemy.y - mark.y) > STILL) {
          blindMarks.set(enemy, { x: enemy.x, y: enemy.y, at: steps });
        } else if (enemy.def.moveSpeed > 0 && (steps - mark.at) / STEPS_PER_SECOND > enemyBlind) {
          enemyBlind = (steps - mark.at) / STEPS_PER_SECOND;
          enemyBlindId = enemy.def.id;
        }
      }
      track('bot', world.player.x, world.player.y, true, 'bot');
    }
  }
  return {
    layoutId,
    turn,
    encounterId,
    cleared: run.phase === 'cleared',
    died: run.ended === 'lost',
    seconds: began === null ? 0 : (steps - began) / STEPS_PER_SECOND,
    hits: world.tally.playerHits - hits,
    enemyStill,
    enemyStillId,
    botStill,
    enemyBlind,
    enemyBlindId,
  };
}

export { TURNS };
