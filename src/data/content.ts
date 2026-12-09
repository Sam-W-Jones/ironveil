import * as z from 'zod';
import { budgetOf, powerLeft } from '../sim/budget';
import { DEFAULT_BUILD_ID, fittedParts, SLOT_KIND, SLOT_NAMES } from '../sim/build';
import buildsFile from './builds.json';
import enemiesFile from './enemies.json';
import partsFile from './parts.json';
import patternsFile from './patterns.json';
import roomFile from './room.json';
import {
  BuildDefSchema,
  EnemyDefSchema,
  PartDefSchema,
  PatternDefSchema,
  RoomDefSchema,
  type BuildDef,
  type EnemyDef,
  type PartDef,
  type PatternDef,
  type RoomDef,
} from './schemas';

/** Everything the simulation reads from src/data, checked and indexed by id. */
export interface Content {
  readonly patterns: ReadonlyMap<string, PatternDef>;
  readonly enemies: ReadonlyMap<string, EnemyDef>;
  readonly room: RoomDef;
  readonly parts: ReadonlyMap<string, PartDef>;
  readonly builds: ReadonlyMap<string, BuildDef>;
}

/** Content files as read from disk, before any checks. */
export interface ContentFiles {
  readonly patterns: unknown;
  readonly enemies: unknown;
  readonly room: unknown;
  readonly parts: unknown;
  readonly builds: unknown;
}

/** Thrown when a content file breaks its schema or points at a missing id. */
export class ContentError extends Error {
  override name = 'ContentError';
}

/** Checks every content file and the ids they use to refer to each other. */
export function parseContent(files: ContentFiles): Content {
  const patterns = indexById('patterns.json', z.array(PatternDefSchema), files.patterns);
  const enemies = indexById('enemies.json', z.array(EnemyDefSchema), files.enemies);
  const room = check('room.json', RoomDefSchema, files.room);
  const parts = indexById('parts.json', z.array(PartDefSchema), files.parts);
  const builds = indexById('builds.json', z.array(BuildDefSchema), files.builds);

  for (const enemy of enemies.values()) {
    for (const { patternId } of enemy.patterns) {
      if (!patterns.has(patternId)) {
        throw new ContentError(`enemies.json: ${enemy.id} uses unknown pattern "${patternId}"`);
      }
    }
  }
  for (const part of parts.values()) {
    if (part.slot === 'arm' && !patterns.has(part.patternId)) {
      throw new ContentError(`parts.json: ${part.id} uses unknown pattern "${part.patternId}"`);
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
  if (!builds.has(DEFAULT_BUILD_ID)) {
    throw new ContentError(`builds.json: the game starts with a "${DEFAULT_BUILD_ID}" build`);
  }
  return { patterns, enemies, room, parts, builds };
}

/** The content shipped with the game. Throws if any file is invalid. */
export function loadBuiltInContent(): Content {
  return parseContent({
    patterns: patternsFile,
    enemies: enemiesFile,
    room: roomFile,
    parts: partsFile,
    builds: buildsFile,
  });
}

function check<T>(file: string, schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new ContentError(`${file} is invalid:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}

function indexById<T extends { id: string }>(
  file: string,
  schema: z.ZodType<T[]>,
  value: unknown,
): Map<string, T> {
  const byId = new Map<string, T>();
  for (const item of check(file, schema, value)) {
    if (byId.has(item.id)) throw new ContentError(`${file}: the id "${item.id}" is used twice`);
    byId.set(item.id, item);
  }
  return byId;
}
