import { MAX_BURST_CHAIN } from '../sim/limits';
import { ContentError } from './checks';
import type { PartDef, PatternDef } from './schemas';

type ArmPart = Extract<PartDef, { slot: 'arm' }>;

/** What patterns.json must get right that one pattern alone cannot show: the bursts that follow from each other. */
export function checkBursts(patterns: ReadonlyMap<string, PatternDef>): void {
  for (const pattern of patterns.values()) checkBurst(pattern, patterns);
}

function checkBurst({ id, burst }: PatternDef, patterns: ReadonlyMap<string, PatternDef>): void {
  if (burst === undefined) return;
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

/** Checks that the patterns an arm of `file` fires are there and hold, and that a shell is not charged. */
export function checkGun(
  file: string,
  { id, patternId, every, charge }: ArmPart,
  patterns: ReadonlyMap<string, PatternDef>,
): void {
  for (const used of [patternId, every?.patternId]) {
    if (used === undefined) continue;
    const pattern = patterns.get(used);
    if (!pattern) throw new ContentError(`${file}: ${id} uses unknown pattern "${used}"`);
    checkBurst(pattern, patterns);
    // A shell does the harm its pattern says, so a charge would change only its heat.
    if (charge && pattern.lob) {
      throw new ContentError(`${file}: ${id} charges "${pattern.id}", which lobs shells`);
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
