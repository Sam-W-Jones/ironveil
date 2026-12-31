import * as z from 'zod';
import type { Shelf } from '../save/saveStore';

/** What the browser remembers of the launches heard: which sets, how many, and whether the last was an odd one. */
const MemorySchema = z.object({
  /** The sets heard since the others that fit were last all heard. */
  heard: z.array(z.string()).catch([]).default([]),
  launches: z.number().int().nonnegative().catch(0).default(0),
  lastOdd: z.boolean().catch(false).default(false),
  /** Whether one has been skipped, or watched to its end: the reminder that a press skips it is not needed again. */
  knowsSkip: z.boolean().catch(false).default(false),
});
export type Memory = z.infer<typeof MemorySchema>;

export const LAUNCH_KEY = 'ironveil.launch';

export const noMemory = (): Memory => MemorySchema.parse({});

/** The memory after one more launch. */
export function afterLaunch(memory: Memory, id: string, odd: boolean): Memory {
  const heard = memory.heard.includes(id) ? memory.heard : [...memory.heard, id];
  return { ...memory, heard, launches: memory.launches + 1, lastOdd: odd };
}

/**
 * Keeps the memory in its own place in the browser, apart from the record. A browser that
 * refuses storage forgets it with the page, and the launches still go on.
 */
export class LaunchMemory {
  private memory: Memory;

  constructor(private readonly shelf: () => Shelf) {
    this.memory = this.read();
  }

  get now(): Memory {
    return this.memory;
  }

  /** Remembers the memory as it is after a launch. */
  keep(next: Memory): void {
    this.memory = next;
    try {
      this.shelf().setItem(LAUNCH_KEY, JSON.stringify(next));
    } catch {
      // Nowhere to keep it: it lasts as long as the page.
    }
  }

  private read(): Memory {
    try {
      const text = this.shelf().getItem(LAUNCH_KEY);
      return text === null ? noMemory() : MemorySchema.parse(JSON.parse(text));
    } catch {
      return noMemory();
    }
  }
}
