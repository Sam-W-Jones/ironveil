import { createRng } from '../../sim/rng';
import type { Block, Lamp, Laying, Smoke } from './laying';
import { works, yard } from './lots';
import { banks, hamlets, railway, roads, town } from './town';

/**
 * What lies on the ground under the fall, from one seed: a town in blocks, the yard it comes down in, a works beside
 * it, water and rails through it, and roads out into the dark.
 */
export interface Land {
  readonly blocks: readonly Block[];
  readonly lamps: readonly Lamp[];
  readonly stacks: readonly Smoke[];
}

/** How far out the roads and the last lights are. */
const OUT = 8200;

export function layLand(seed: number): Land {
  const rng = createRng(seed);
  const land: Laying = { blocks: [], lamps: [], stacks: [] };
  yard(land);
  town(land, rng);
  works(land, rng);
  banks(land, rng);
  railway(land);
  roads(land, rng, OUT);
  hamlets(land, rng, OUT);
  return land;
}
