import type { Made } from './fakeAudio';

/** The most nodes there are at once, when, and what they are. */
export interface Cost {
  readonly most: number;
  readonly at: number;
  readonly kinds: Readonly<Record<string, number>>;
}

/** Whether what a node makes reaches another. */
export function reaches(node: Made, end: Made): boolean {
  if (node === end) return true;
  for (const next of node.feeds) if (reaches(next, end)) return true;
  return false;
}

/**
 * Counts the nodes in the graph at once: the first `desk` of them, which are there throughout, and
 * each of the rest from when its note is put on the clock, `ahead` seconds before it sounds, until
 * the last source that feeds it has ended. `only` looks at one moment.
 */
export function nodesAlive(
  nodes: readonly Made[],
  desk: number,
  ahead: number,
  only?: number,
): Cost {
  const standing = new Set(nodes.slice(0, desk));
  const from = new Map<Made, number>();
  const to = new Map<Made, number>();
  const reach = (node: Made, start: number, end: number): void => {
    from.set(node, Math.min(from.get(node) ?? Infinity, start));
    to.set(node, Math.max(to.get(node) ?? 0, end));
    for (const next of node.feeds) if (!standing.has(next)) reach(next, start, end);
  };
  for (const node of nodes) {
    if (node.from === undefined || standing.has(node)) continue;
    if (node.to === undefined) throw new Error(`a ${node.kind} that never stops`);
    reach(node, node.from - ahead, node.to);
  }
  const there = (moment: number): Made[] =>
    nodes.filter(
      (node) => standing.has(node) || (from.get(node)! <= moment && to.get(node)! >= moment),
    );
  let best: Made[] = [];
  let at = 0;
  for (const moment of only === undefined ? new Set([0, ...from.values()]) : [only]) {
    const now = there(moment);
    if (now.length > best.length) [best, at] = [now, moment];
  }
  const kinds: Record<string, number> = {};
  for (const { kind } of best) kinds[kind] = (kinds[kind] ?? 0) + 1;
  return { most: best.length, at, kinds };
}
