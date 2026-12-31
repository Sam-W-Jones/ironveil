import type { Tuning } from '../config/tuning';
import type { Content } from '../data/content';
import { isMade } from '../data/mods';
import { remakeUpgraded } from '../data/upgrades';
import type { Build } from '../sim/build';

type Groups = Record<string, Record<string, unknown>>;

/**
 * The content the panel can change, as the files in src/data would hold it.
 * builds.json has no numbers, so it never changes. The parts and patterns made
 * from modifiers and upgrades are not in it: mods.json and src/data/upgrades make
 * them again.
 */
export function contentFiles(content: Content): Record<string, unknown> {
  return {
    'patterns.json': [...content.patterns.values()].filter((pattern) => !isMade(pattern)),
    'enemies.json': [...content.enemies.values()],
    'elites.json': [...content.elites.values()],
    'room.json': content.room,
    'parts.json': [...content.parts.values()].filter((part) => !isMade(part)),
    'mods.json': [...content.mods.values()],
    upgrades: [...content.upgrades.values()],
    'couplings.json': [...content.couplings.values()],
    'loot.json': [...content.loot.values()],
    'threats.json': content.threats,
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
 * values that moved, whole content files that changed, and the build they
 * were tried with, when there is one.
 */
export function describeChanges(
  tuning: Tuning,
  defaults: Tuning,
  content: Content,
  original: Content,
  build?: Build,
): string {
  return JSON.stringify(
    {
      ...(build && { build }),
      tuning: tuningChanges(tuning, defaults),
      content: contentChanges(content, original),
    },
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
  for (const [id, def] of current.elites) {
    Object.assign(def, structuredClone(original.elites.get(id)));
  }
  Object.assign(current.room, structuredClone(original.room));
  for (const [id, def] of current.parts) {
    Object.assign(def, structuredClone(original.parts.get(id)));
  }
  for (const [id, def] of current.mods) {
    Object.assign(def, structuredClone(original.mods.get(id)));
  }
  for (const [id, def] of current.upgrades) {
    Object.assign(def, structuredClone(original.upgrades.get(id)));
  }
  for (const [id, def] of current.couplings) {
    Object.assign(def, structuredClone(original.couplings.get(id)));
  }
  for (const [id, def] of current.loot) {
    Object.assign(def, structuredClone(original.loot.get(id)));
  }
  current.threats.forEach((def, at) => Object.assign(def, structuredClone(original.threats[at])));
  remakeUpgraded(current);
}
