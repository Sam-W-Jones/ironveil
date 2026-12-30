import {
  PartDefSchema,
  PatternDefSchema,
  type PartDef,
  type PatternDef,
} from '../../src/data/schemas';
import { putPart, type SlotName } from '../../src/sim/build';
import { DEFAULT_BUILD_ID } from '../../src/sim/build';
import type { World } from '../../src/sim/world';

/** Shared by the tests of the abilities no shipped part need have: a part with some of its fields changed. */

type Fields = Record<string, unknown>;

/** Adds a pattern to a world's content: a plain round's, with these fields. */
export function addPattern(world: World, id: string, fields: Partial<PatternDef>): void {
  const pattern = PatternDefSchema.parse({
    ...{ id, bulletsPerVolley: 1, spreadDeg: 0, speed: 600 },
    ...{ volleys: 1, volleyIntervalMs: 0, aim: 'fixed', bulletRadius: 3 },
    ...fields,
  });
  (world.content.patterns as Map<string, PatternDef>).set(id, pattern);
}

/**
 * Fits a part made from the shipped `base` with these fields changed, and
 * leaves the rest of the starting build but for the other arm, so that one gun
 * fires. `pattern` is what an arm then fires, in place of its own.
 */
export function fitOdd(
  world: World,
  slot: SlotName,
  base: string,
  fields: Fields,
  pattern?: Partial<PatternDef>,
): PartDef {
  const id = `odd-${slot}`;
  const plain = world.content.parts.get(base)!;
  if (pattern) addPattern(world, id, pattern);
  const part = PartDefSchema.parse({
    ...plain,
    ...fields,
    ...(pattern && { patternId: id }),
    id,
  });
  (world.content.parts as Map<string, PartDef>).set(id, part);
  putPart(world.player.build, slot, id);
  return part;
}

/** Takes every part out that may be, so that nothing but the one fitted next does anything. */
export function strip(world: World): void {
  for (const slot of ['leftArm', 'rightArm', 'head', 'back'] as const) {
    putPart(world.player.build, slot, null);
  }
}

/** Legs like the starting ones, whose dash has these fields too. */
export function fitDash(world: World, dash: Fields): void {
  const { legs } = world.content.builds.get(DEFAULT_BUILD_ID)!.slots;
  const plain = world.content.parts.get(legs)!;
  if (plain.slot !== 'legs') throw new Error('not legs');
  fitOdd(world, 'legs', legs, { dash: { ...plain.dash, ...dash } });
}
