import * as z from 'zod';
import { budgetOf, powerLeft } from '../sim/budget';
import { DEFAULT_BUILD_ID, fittedParts, SLOT_KIND, SLOT_NAMES } from '../sim/build';
import buildsFile from './builds.json';
import { check, ContentError, indexById } from './checks';
import elitesFile from './elites.json';
import encountersFile from './encounters.json';
import { checkEnemies, checkTraits } from './enemyChecks';
import enemiesFile from './enemies.json';
import { parseLoot } from './lootContent';
import lootFile from './loot.json';
import partsFile from './parts.json';
import { checkBursts } from './patternChecks';
import patternsFile from './patterns.json';
import roomFile from './room.json';
import roomsFile from './rooms.json';
import { parseRunContent, type RunContent, type RunFiles } from './runContent';
import {
  BuildDefSchema,
  EnemyDefSchema,
  PartDefSchema,
  PatternDefSchema,
  RoomDefSchema,
  ThreatDefSchema,
  TraitDefSchema,
  type BuildDef,
  type EnemyDef,
  type LootDef,
  type PartDef,
  type PatternDef,
  type RoomDef,
  type ThreatDef,
  type TraitDef,
} from './schemas';
import sectorsFile from './sectors.json';
import threatsFile from './threats.json';

export { ContentError } from './checks';

/** Everything the simulation reads from src/data, checked and indexed by id. */
export interface Content extends RunContent {
  readonly patterns: ReadonlyMap<string, PatternDef>;
  readonly enemies: ReadonlyMap<string, EnemyDef>;
  /** The traits that make an enemy an elite. */
  readonly elites: ReadonlyMap<string, TraitDef>;
  /** The sandbox's room. A run's rooms are in `rooms`. */
  readonly room: RoomDef;
  readonly parts: ReadonlyMap<string, PartDef>;
  readonly builds: ReadonlyMap<string, BuildDef>;
  /** What each sector pays in parts, by the sector's id. */
  readonly loot: ReadonlyMap<string, LootDef>;
  /** The levels a run can be played at above 0, the first being level 1. */
  readonly threats: readonly ThreatDef[];
}

/** Content files as read from disk, before any checks. */
export interface ContentFiles extends RunFiles {
  readonly patterns: unknown;
  readonly enemies: unknown;
  readonly elites: unknown;
  readonly room: unknown;
  readonly parts: unknown;
  readonly builds: unknown;
  readonly loot: unknown;
  readonly threats: unknown;
}

/** Checks every content file and the ids they use to refer to each other. */
export function parseContent(files: ContentFiles): Content {
  const patterns = indexById('patterns.json', z.array(PatternDefSchema), files.patterns);
  const enemies = indexById('enemies.json', z.array(EnemyDefSchema), files.enemies);
  const elites = indexById('elites.json', z.array(TraitDefSchema), files.elites);
  const room = check('room.json', RoomDefSchema, files.room);
  const parts = indexById('parts.json', z.array(PartDefSchema), files.parts);
  const builds = indexById('builds.json', z.array(BuildDefSchema), files.builds);

  checkBursts(patterns);
  checkEnemies({ patterns, enemies, builds });
  checkTraits(elites, patterns);
  for (const part of parts.values()) {
    if (part.slot !== 'arm' || part.patternId === undefined) continue;
    const pattern = patterns.get(part.patternId);
    if (!pattern) {
      throw new ContentError(`parts.json: ${part.id} uses unknown pattern "${part.patternId}"`);
    }
    // A shell does the harm its pattern says, so a charge would change only its heat.
    if (part.charge && pattern.lob) {
      throw new ContentError(`parts.json: ${part.id} charges "${pattern.id}", which lobs shells`);
    }
  }
  for (const build of builds.values()) {
    for (const slot of SLOT_NAMES) {
      const id = build.slots[slot];
      if (id === null) continue;
      const kind = SLOT_KIND[slot];
      if (parts.get(id)?.slot !== kind) {
        throw new ContentError(
          `builds.json: ${build.id}.${slot} takes a part of kind "${kind}", not "${id}"`,
        );
      }
    }
    // Power is a hard limit, so no build may start over it.
    const budget = budgetOf(fittedParts(build.slots, parts));
    if (powerLeft(budget) < 0) {
      throw new ContentError(
        `builds.json: ${build.id} draws ${budget.powerDraw} power, but its core supplies ${budget.powerSupply}`,
      );
    }
  }
  if (builds.get(DEFAULT_BUILD_ID)?.start?.opensAfter !== null) {
    throw new ContentError(
      `builds.json: the game starts with a "${DEFAULT_BUILD_ID}" build, which must always be open`,
    );
  }
  const run = parseRunContent(files, enemies, elites);
  const loot = parseLoot(files.loot, run.sectors, parts);
  const threats = check('threats.json', z.array(ThreatDefSchema), files.threats);
  for (const { id, start } of builds.values()) {
    const after = start?.opensAfter ?? null;
    if (after !== null && !run.sectors.some((sector) => sector.id === after)) {
      throw new ContentError(`builds.json: ${id} opens after "${after}", which is no sector`);
    }
  }
  return { patterns, enemies, elites, room, parts, builds, ...run, loot, threats };
}

/** The content shipped with the game. Throws if any file is invalid. */
export function loadBuiltInContent(): Content {
  return parseContent({
    patterns: patternsFile,
    enemies: enemiesFile,
    elites: elitesFile,
    room: roomFile,
    parts: partsFile,
    builds: buildsFile,
    rooms: roomsFile,
    encounters: encountersFile,
    sectors: sectorsFile,
    loot: lootFile,
    threats: threatsFile,
  });
}
