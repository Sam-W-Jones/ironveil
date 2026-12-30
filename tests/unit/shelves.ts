import type { Shelf } from '../../src/save/saveStore';

/** A shelf in memory, in place of the browser's storage: what it holds, and how often it was written to. */
export function memory(
  start: Record<string, string> = {},
): Shelf & { held: Record<string, string>; writes: number } {
  const held = { ...start };
  return {
    held,
    writes: 0,
    getItem: (key) => held[key] ?? null,
    setItem(key, value) {
      this.writes += 1;
      held[key] = value;
    },
  };
}
