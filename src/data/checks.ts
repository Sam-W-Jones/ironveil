import * as z from 'zod';

/** The checks every content file goes through when it is read: see content.ts. */

/** Thrown when a content file breaks its schema or points at a missing id. */
export class ContentError extends Error {
  override name = 'ContentError';
}

/** Checks a file against its schema, and says which file it was if it fails. */
export function check<T>(file: string, schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new ContentError(`${file} is invalid:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}

/** Checks a file that lists things with ids, and indexes them by id in the file's order. */
export function indexById<T extends { id: string }>(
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
