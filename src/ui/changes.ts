import type { Tuning } from '../config/tuning';
import type { Content } from '../data/content';

type Groups = Record<string, Record<string, unknown>>;

/** The content as the three files in src/data would hold it. */
export function contentFiles(content: Content): Record<string, unknown> {
  return {
    'patterns.json': [...content.patterns.values()],
    'enemies.json': [...content.enemies.values()],
    'room.json': content.room,
  };
}

/** Tuning values that differ from the defaults, grouped as in tuning.ts. */
export function tuningChanges(current: Tuning, defaults: Tuning): Groups {
  const changes: Groups = {};
  for (const [group, values] of Object.entries(current as unknown as Groups)) {
    for (const [key, value] of Object.entries(values)) {
      if (value !== (defaults as unknown as Groups)[group]?.[key]) {
        (changes[group] ??= {})[key] = value;
      }
    }
  }
  return changes;
}

/** Whole content files that differ from the originals, ready to paste back. */
export function contentChanges(current: Content, original: Content): Record<string, unknown> {
  const now = contentFiles(current);
  const before = contentFiles(original);
  const changes: Record<string, unknown> = {};
  for (const [file, value] of Object.entries(now)) {
    if (JSON.stringify(value) !== JSON.stringify(before[file])) changes[file] = value;
  }
  return changes;
}

/**
 * Everything changed in the panel, as JSON to paste to the developer: tuning
 * values that moved, and whole content files that changed.
 */
export function describeChanges(
  tuning: Tuning,
  defaults: Tuning,
  content: Content,
  original: Content,
): string {
  return JSON.stringify(
    { tuning: tuningChanges(tuning, defaults), content: contentChanges(content, original) },
    null,
    2,
  );
}

/** Puts every tuning value back to its default, in place. */
export function resetTuning(current: Tuning, defaults: Tuning): void {
  for (const [group, values] of Object.entries(defaults as unknown as Groups)) {
    Object.assign((current as unknown as Groups)[group]!, values);
  }
}

/** Puts every content value back to the original, in place, so the world sees it. */
export function resetContent(current: Content, original: Content): void {
  for (const [id, def] of current.patterns) {
    Object.assign(def, structuredClone(original.patterns.get(id)));
  }
  for (const [id, def] of current.enemies) {
    Object.assign(def, structuredClone(original.enemies.get(id)));
  }
  Object.assign(current.room, structuredClone(original.room));
}
