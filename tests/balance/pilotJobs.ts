import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { loadBuiltInContent } from '../../src/data/content';
import { SKILL_IDS, type SkillId } from './skills';
import { playJob, type Job, type RunRecord } from './pilotRun';

/**
 * What `npm run balance:pilot` plays, and how it is shared between two
 * processes. Environment, all optional:
 *   PILOT_BUILDS   comma list of builds (start,light,heavy)
 *   PILOT_SKILLS   comma list (newcomer,practised,good)
 *   PILOT_LEVELS   threat levels (0,4,8)
 *   PILOT_SEEDS    how many seeds each (20)
 *   PILOT_FIRST    the first seed (1)
 *   PILOT_MODE     rooms (every room) or bosses (straight for the bosses): rooms
 *   PILOT_GEAR     fixed keeps the parts a build begins with: pilotBuilds.ts has some to compare
 *   PILOT_TUNING   numbers of the tuning to try: guard.hits=4,guard.idleMs=3000
 *   PILOT_OUT      the JSON file (/tmp/balance-pilot.json)
 * A run that was played already, by the same settings, is read back, not played again.
 */

declare const process: { readonly env: Readonly<Record<string, string | undefined>> };

const list = (name: string, fallback: string): string[] =>
  (process.env[name] ?? fallback).split(',').filter((word) => word !== '');

export const OUT = process.env.PILOT_OUT ?? '/tmp/balance-pilot.json';
export const PROCESSES = 2;

export function wanted(): Job[] {
  const builds = list('PILOT_BUILDS', 'start,light,heavy');
  const skills = list('PILOT_SKILLS', SKILL_IDS.join(',')) as SkillId[];
  const levels = list('PILOT_LEVELS', '0,4,8').map(Number);
  const seeds = Number(process.env.PILOT_SEEDS ?? 20);
  const first = Number(process.env.PILOT_FIRST ?? 1);
  const straight = (process.env.PILOT_MODE ?? 'rooms') === 'bosses';
  const fixed = process.env.PILOT_GEAR === 'fixed';
  const tuning = process.env.PILOT_TUNING;
  const jobs: Job[] = [];
  for (let seed = first; seed < first + seeds; seed++) {
    for (const level of levels) {
      for (const build of builds) {
        for (const skill of skills) {
          jobs.push({
            build,
            skill,
            level,
            straight,
            seed,
            ...(fixed && { fixed }),
            ...(tuning && { tuning }),
          });
        }
      }
    }
  }
  return jobs;
}

export const keyOf = (j: Job): string =>
  `${j.build} ${j.skill} ${j.level} ${j.straight ? 'bosses' : 'rooms'} ${j.seed}${j.fixed ? ' fixed' : ''} ${j.tuning ?? ''}`.trimEnd();

export const partFile = (shard: number): string => `${OUT}.part${shard}`;

/** The runs written to one part file so far. */
export function readPart(shard: number): Map<string, RunRecord> {
  const found = new Map<string, RunRecord>();
  if (!existsSync(partFile(shard))) return found;
  for (const line of readFileSync(partFile(shard), 'utf8').split('\n')) {
    if (line === '') continue;
    const { key, record } = JSON.parse(line) as { key: string; record: RunRecord };
    found.set(key, record);
  }
  return found;
}

/** Plays this shard's share of the jobs, one at a time, writing each as it ends. */
export function runShard(shard: number): void {
  const content = loadBuiltInContent();
  const done = readPart(shard);
  if (done.size === 0) writeFileSync(partFile(shard), '');
  wanted().forEach((job, n) => {
    if (n % PROCESSES !== shard || done.has(keyOf(job))) return;
    const record = playJob(content, job);
    appendFileSync(partFile(shard), `${JSON.stringify({ key: keyOf(job), record })}\n`);
  });
}

/** Every wanted run that has been played, from both part files. */
export function played(): RunRecord[] {
  const all = new Map<string, RunRecord>();
  for (let shard = 0; shard < PROCESSES; shard++) {
    for (const [key, record] of readPart(shard)) all.set(key, record);
  }
  return wanted().flatMap((job) => all.get(keyOf(job)) ?? []);
}
