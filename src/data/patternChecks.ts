import { MAX_BURST_CHAIN } from '../sim/limits';
import { ContentError } from './checks';
import type { PatternDef } from './schemas';

/** What patterns.json must get right that one pattern alone cannot show: the bursts that follow from each other. */
export function checkBursts(patterns: ReadonlyMap<string, PatternDef>): void {
  for (const { id, burst } of patterns.values()) {
    if (burst === undefined) continue;
    const def = patterns.get(burst);
    if (!def) throw new ContentError(`patterns.json: ${id} bursts into unknown pattern "${burst}"`);
    if (def.volleys !== 1) {
      throw new ContentError(
        `patterns.json: ${id} bursts into "${burst}", which must be a single volley`,
      );
    }
    if (def.lob) {
      throw new ContentError(`patterns.json: ${id} bursts into "${burst}", which must not lob`);
    }
    const chain = chainFrom(id, patterns);
    if (chain.length - 1 > MAX_BURST_CHAIN) {
      throw new ContentError(
        `patterns.json: ${chain.join(' > ')}: at most ${MAX_BURST_CHAIN} bursts may follow from each other`,
      );
    }
  }
}

/** A pattern and the bursts that follow from it, up to one more than are allowed, so a loop ends too. */
function chainFrom(id: string, patterns: ReadonlyMap<string, PatternDef>): string[] {
  const chain = [id];
  let next = patterns.get(id)?.burst;
  while (next !== undefined && chain.length <= MAX_BURST_CHAIN + 1) {
    chain.push(next);
    next = patterns.get(next)?.burst;
  }
  return chain;
}
