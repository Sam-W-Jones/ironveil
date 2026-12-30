import { defaultTuning } from '../../src/config/tuning';
import type { Content } from '../../src/data/content';
import { repairAll } from '../../src/sim/armour';
import { noCrates } from '../../src/sim/arena';
import { bodyFits } from '../../src/sim/body';
import { healthOf } from '../../src/sim/enemies';
import { phaseShareOf } from '../../src/sim/enemy';
import type { MapRoom } from '../../src/sim/map';
import { visit } from '../../src/sim/run';
import { bossOf } from '../../src/sim/runState';
import { STEPS_PER_SECOND } from '../../src/sim/time';
import { createWorld, step, type World } from '../../src/sim/world';
import { RunBot } from '../unit/runBot';
import { Pilot } from './pilot';
import { attackLabel, nearBullets } from './pilotLabel';
import { SKILLS, type SkillId } from './skills';

/** One boss fought alone in its own room, by a pilot or the plain bot: how long, how hurt, and what looked wrong. */

export const BOSSES = [
  { id: 'gatekeeper', sector: 0 },
  { id: 'drover', sector: 0 },
  { id: 'loom', sector: 1 },
  { id: 'turnstile', sector: 1 },
  { id: 'paragon', sector: 2 },
  { id: 'twain', sector: 2 },
] as const;

export interface DuelOptions {
  readonly boss: string;
  readonly level: number;
  readonly build: string;
  readonly seed: number;
  readonly player: SkillId | 'bot';
  /** Armour is mended each step, so the fight is never lost. */
  readonly mend?: boolean;
  /** In seconds. */
  readonly limit?: number;
  readonly onStep?: (world: World, seconds: number) => void;
}

export interface DuelResult {
  readonly seconds: number;
  readonly hits: number;
  readonly won: boolean;
  readonly lost: boolean;
  readonly timedOut: boolean;
  /** At each phase begun: the second, and the share of health left. */
  readonly phases: { at: number; left: number; due: number; enemy: number }[];
  readonly notes: string[];
  /** Pips lost by `enemy pattern`. */
  readonly labels: Record<string, number>;
}

export function duel(content: Content, o: DuelOptions): DuelResult {
  const spec = BOSSES.find((b) => b.id === o.boss)!;
  const sector = content.sectors[spec.sector];
  const choice = sector.bosses.find((b) => b.encounterId === o.boss)!;
  const { slots } = content.builds.get(o.build)!;
  const world = createWorld({
    seed: o.seed,
    tuning: defaultTuning(),
    content,
    mode: 'run',
    build: { ...slots },
    buildId: o.build,
    level: o.level,
  });
  const run = world.run!;
  // Enter the sector, then put this boss in its boss room before walking in.
  visit(world, spec.sector, 'start');
  const room = run.map.rooms.find((r) => r.kind === 'boss')! as {
    -readonly [K in keyof MapRoom]: MapRoom[K];
  };
  room.templateId = choice.roomId;
  room.encounterId = choice.encounterId;
  visit(world, spec.sector, 'boss');
  const actor =
    o.player === 'bot' ? new RunBot(world) : new Pilot(world, SKILLS[o.player], o.seed, true);
  const limit = (o.limit ?? 240) * STEPS_PER_SECOND;
  const phases: DuelResult['phases'] = [];
  const notes: string[] = [];
  const labels: Record<string, number> = {};
  let began = -1;
  let hits0 = 0;
  const lastPhase = new Map<number, number>();
  let lastHarm = 0;
  let sinceHarm = 0;
  let worst = 0;
  for (let i = 0; i < 40 * 3600 && !run.ended; i++) {
    const fighting = run.phase === 'fighting';
    if (fighting && began < 0) {
      began = world.tick;
      hits0 = world.tally.playerHits;
    }
    if (began >= 0 && !fighting) break;
    if (began >= 0 && world.tick - began > limit) break;
    const near = began >= 0 ? nearBullets(world) : [];
    const before = world.tally.playerHits;
    const pips = run.stats.damageTaken;
    step(world, actor.input());
    if (world.tally.playerHits > before) {
      const label = attackLabel(world, near);
      labels[label] = (labels[label] ?? 0) + (run.stats.damageTaken - pips);
    }
    if (o.mend) repairAll(world.player.armour);
    if (began < 0) continue;
    const t = (world.tick - began) / STEPS_PER_SECOND;
    o.onStep?.(world, t);
    const boss = bossOf(world);
    if (!boss) continue;
    for (const e of world.enemies) {
      if (lastPhase.get(e.id) !== e.phase) {
        if (lastPhase.has(e.id)) {
          phases.push({
            at: t,
            left: 1 - e.harm / healthOf(e),
            due: 1 - phaseShareOf(e, e.phase - 1),
            enemy: e.id,
          });
        }
        lastPhase.set(e.id, e.phase);
      }
      if (!e.def.flies && !bodyFits(e, e.def.radius - 1, noCrates(world.arena)))
        notes.push(
          `${t.toFixed(1)}s ${e.def.id}#${e.id} inside cover or off floor at ${e.x | 0},${e.y | 0}`,
        );
    }
    if (boss.harm === lastHarm) sinceHarm += 1;
    else sinceHarm = 0;
    lastHarm = boss.harm;
    worst = Math.max(worst, sinceHarm);
  }
  if (worst / STEPS_PER_SECOND > 20)
    notes.push(`${(worst / 60).toFixed(0)}s with no harm to the boss`);
  const seconds = began < 0 ? 0 : (world.tick - began) / STEPS_PER_SECOND;
  return {
    seconds,
    hits: world.tally.playerHits - hits0,
    won: run.phase !== 'fighting' && began >= 0 && run.ended !== 'lost',
    lost: run.ended === 'lost',
    timedOut: began >= 0 && run.phase === 'fighting' && !run.ended,
    phases,
    notes: [...new Set(notes)].slice(0, 6),
    labels,
  };
}
