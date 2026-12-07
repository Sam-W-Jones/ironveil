import * as z from 'zod';
import enemiesFile from './enemies.json';
import patternsFile from './patterns.json';
import roomFile from './room.json';
import {
  EnemyDefSchema,
  PatternDefSchema,
  RoomDefSchema,
  type EnemyDef,
  type PatternDef,
  type RoomDef,
} from './schemas';
import { PLAYER_PATTERN_ID } from '../sim/weapon';

/** Everything the simulation reads from src/data, checked and indexed by id. */
export interface Content {
  readonly patterns: ReadonlyMap<string, PatternDef>;
  readonly enemies: ReadonlyMap<string, EnemyDef>;
  readonly room: RoomDef;
}

/** Content files as read from disk, before any checks. */
export interface ContentFiles {
  readonly patterns: unknown;
  readonly enemies: unknown;
  readonly room: unknown;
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

  for (const enemy of enemies.values()) {
    for (const { patternId } of enemy.patterns) {
      if (!patterns.has(patternId)) {
        throw new ContentError(`enemies.json: ${enemy.id} uses unknown pattern "${patternId}"`);
      }
    }
  }
  if (!patterns.has(PLAYER_PATTERN_ID)) {
    throw new ContentError(
      `patterns.json: the player's gun needs a "${PLAYER_PATTERN_ID}" pattern`,
    );
  }
  return { patterns, enemies, room };
}

/** The content shipped with the game. Throws if any file is invalid. */
export function loadBuiltInContent(): Content {
  return parseContent({ patterns: patternsFile, enemies: enemiesFile, room: roomFile });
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
