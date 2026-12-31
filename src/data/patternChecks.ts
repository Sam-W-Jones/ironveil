import { MAX_BURST_CHAIN } from '../sim/limits';
import { ContentError } from './checks';
import type { CouplingDef, PartDef, PatternDef } from './schemas';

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
  // A shell's burst may throw shells, if each lands a set distance from where it was fired.
  if (def.lob && def.lob.reach === undefined) {
    throw new ContentError(
      `patterns.json: ${id} bursts into "${burst}", which lobs without a lob.reach`,
    );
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
  { id, patternId, every, charge, auto }: ArmPart,
  patterns: ReadonlyMap<string, PatternDef>,
): void {
  for (const used of [patternId, every?.patternId, charge?.full]) {
    if (used === undefined) continue;
    const pattern = patterns.get(used);
    if (!pattern) throw new ContentError(`${file}: ${id} uses unknown pattern "${used}"`);
    checkBurst(pattern, patterns);
    // A shell does the harm its pattern says, so a charge would change only its heat.
    if (charge && pattern.lob) {
      throw new ContentError(`${file}: ${id} charges "${pattern.id}", which lobs shells`);
    }
    if (auto && auto.count > 1 && pattern.volleys !== 1) {
      throw new ContentError(`${file}: ${id} is a pair, so "${pattern.id}" must be one volley`);
    }
  }
}

/** Checks that every pattern a back part or a coupling names is there, however deep in its fields it names it. */
export function checkGear(
  parts: ReadonlyMap<string, PartDef>,
  couplings: ReadonlyMap<string, CouplingDef>,
  patterns: ReadonlyMap<string, PatternDef>,
): void {
  const look = (file: string, id: string, fields: object): void => {
    for (const [key, value] of Object.entries(fields)) {
      if (key === 'patternId' && !patterns.has(String(value))) {
        throw new ContentError(`${file}: ${id} uses unknown pattern "${value}"`);
      }
      if (typeof value === 'object' && value !== null) look(file, id, value);
    }
  };
  for (const part of parts.values()) if (part.slot === 'back') look('parts.json', part.id, part);
  for (const { id, parts: sides } of couplings.values()) look('couplings.json', id, sides);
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
