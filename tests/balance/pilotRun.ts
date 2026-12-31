import { defaultTuning, type Tuning } from '../../src/config/tuning';
import type { Content } from '../../src/data/content';
import type { Build } from '../../src/sim/build';
import { isOverheated } from '../../src/sim/heat';
import { STEPS_PER_SECOND } from '../../src/sim/time';
import { createWorld, step, type World } from '../../src/sim/world';
import { Pilot } from './pilot';
import { SKILLS, type SkillId } from './skills';
import { BUILDS } from './pilotBuilds';
import { attackLabel, nearBullets } from './pilotLabel';

/** One run played by the pilot, and what to keep of it. */

export interface FightRecord {
  readonly sector: number;
  readonly roomKind: string;
  readonly encounterId: string;
  readonly boss: boolean;
  readonly seconds: number;
  /** Hits taken, and pips lost, in it. */
  readonly hits: number;
  readonly pips: number;
  readonly cleared: boolean;
}

export interface RunRecord {
  readonly build: string;
  readonly skill: SkillId;
  readonly level: number;
  readonly straight: boolean;
  readonly seed: number;
  readonly result: 'won' | 'lost' | 'stuck';
  readonly steps: number;
  readonly fightSteps: number;
  readonly end: { sector: number; roomKind: string; encounterId: string; fighting: boolean } | null;
  readonly fights: FightRecord[];
  /** Pips lost, by `enemy attack`. */
  readonly damage: Record<string, number>;
  readonly found: number;
  readonly fitted: number;
  /** Parts stripped, upgrades made, and the scrap left when it ended. */
  readonly stripped: number;
  readonly upgraded: number;
  readonly scrap: number;
  readonly locks: number;
  readonly burns: number;
  readonly dashes: number;
  readonly grazes: number;
  /** Hits a guard took whole. */
  readonly guarded: number;
  /** The build worn when the last sector's boss fight began, if it got there. */
  readonly lastBoss: Build | null;
}

export interface Job {
  readonly build: string;
  readonly skill: SkillId;
  readonly level: number;
  readonly straight: boolean;
  readonly seed: number;
  /** Whether it keeps the parts it began with. */
  readonly fixed?: boolean;
  /** Numbers of the tuning to try, as `guard.hits=4,guard.idleMs=3000`. */
  readonly tuning?: string;
}

/** The tuning with some of its numbers changed. */
function tuningWith(changes = ''): Tuning {
  const tuning = defaultTuning();
  for (const change of changes.split(',').filter((word) => word !== '')) {
    const [group, key, value] = change.split(/[.=]/);
    const numbers = (tuning as unknown as Record<string, Record<string, number>>)[group];
    if (typeof numbers?.[key] !== 'number') throw new Error(`no number ${group}.${key}`);
    numbers[key] = Number(value);
  }
  return tuning;
}

/** A fight that goes on this long, in seconds, ends the run as stuck. */
const STUCK = 240;

export function playJob(content: Content, job: Job, maxMinutes = 60, onHit?: HitWatch): RunRecord {
  const slots = content.builds.get(job.build)?.slots ?? BUILDS[job.build];
  const world = createWorld({
    seed: job.seed,
    tuning: tuningWith(job.tuning),
    content,
    mode: 'run',
    build: { ...slots },
    buildId: content.builds.has(job.build) ? job.build : 'start',
    level: job.level,
  });
  const pilot = new Pilot(world, SKILLS[job.skill], job.seed, job.straight, job.fixed);
  return play(world, pilot, job, maxMinutes, onHit);
}

/** Told of each hit on the mech, with its label: for looking at how a pilot is hurt. */
export type HitWatch = (world: World, pilot: Pilot, label: string) => void;

function play(
  world: World,
  pilot: Pilot,
  job: Job,
  maxMinutes: number,
  onHit?: HitWatch,
): RunRecord {
  const run = world.run!;
  const { tally, player, content } = world;
  const lastSector = content.sectors.length - 1;
  const fights: FightRecord[] = [];
  const damage: Record<string, number> = {};
  const seen = new Set<number>();
  let found = 0;
  let began = -1;
  let hits0 = 0;
  let pips0 = 0;
  let fightSteps = 0;
  let locks = 0;
  let wasLocked = false;
  let kind = '';
  let enc = '';
  let lastBoss: Build | null = null;
  const stuckAt = STUCK * STEPS_PER_SECOND;
  const close = (cleared: boolean): void => {
    if (began < 0) return;
    const sector = run.sector;
    fights.push({
      sector,
      roomKind: kind,
      encounterId: enc,
      boss: kind === 'boss',
      seconds: (world.tick - began) / STEPS_PER_SECOND,
      hits: tally.playerHits - hits0,
      pips: run.stats.damageTaken - pips0,
      cleared,
    });
    began = -1;
  };
  for (let i = 0; i < maxMinutes * 3600 && !run.ended; i++) {
    const fighting = run.phase === 'fighting';
    if (fighting && began < 0) {
      began = world.tick;
      hits0 = tally.playerHits;
      pips0 = run.stats.damageTaken;
      const room = run.map.rooms[run.roomId];
      kind = room.kind;
      enc = room.encounterId ?? '';
      if (kind === 'boss' && run.sector === lastSector) lastBoss = { ...player.build };
    }
    if (fighting && world.tick - began > stuckAt) break;
    const input = pilot.input();
    const before = tally.playerHits;
    const pips = run.stats.damageTaken;
    const near = fighting ? nearBullets(world) : [];
    const refit = world.refit !== null;
    step(world, input);
    if (fighting) fightSteps += 1;
    if (!refit) {
      for (const { id } of world.floor.items) {
        if (seen.has(id)) continue;
        seen.add(id);
        // One that turns up while the bay is open is a part taken off.
        if (!world.refit) found += 1;
      }
    }
    const locked = isOverheated(player.weapon.heat);
    if (locked && !wasLocked) locks += 1;
    wasLocked = locked;
    if (tally.playerHits > before) {
      const label = attackLabel(world, near);
      damage[label] = (damage[label] ?? 0) + (run.stats.damageTaken - pips);
      onHit?.(world, pilot, label);
    }
    if (began >= 0 && run.phase !== 'fighting') close(true);
  }
  const ended = run.ended;
  const room = run.map.rooms[run.roomId];
  const end =
    ended === 'won' || !room
      ? null
      : {
          sector: run.sector,
          roomKind: room.kind,
          encounterId: room.encounterId ?? '',
          fighting: began >= 0,
        };
  if (began >= 0) close(false);
  const result: RunRecord['result'] = ended === 'won' ? 'won' : ended === 'lost' ? 'lost' : 'stuck';
  return {
    ...job,
    result,
    steps: world.tick,
    fightSteps,
    end,
    fights,
    damage,
    found,
    fitted: tally.partsFitted,
    stripped: tally.partsStripped,
    upgraded: tally.partsUpgraded,
    scrap: run.scrap,
    locks,
    burns: tally.burns,
    dashes: tally.dashes,
    grazes: tally.grazes,
    guarded: tally.guardBroken,
    lastBoss,
  };
}
