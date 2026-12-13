import type { Content } from '../data/content';
import { partOf, type Build, type Offline } from '../sim/build';
import type { PerArm } from '../sim/weapon';

/**
 * How a build's parts are drawn, worked out from their data. It loads no
 * Phaser, so the refit screen's layout can be tested without a browser.
 */

/** An arm's barrel as drawn, from its part. */
export interface BarrelLook {
  readonly length: number;
  readonly width: number;
}

/** The mech's parts as drawn, from their data: see the `look` of each in parts.json. */
export interface MechLook {
  /** The core: the body, a square this size. */
  readonly size: number;
  readonly legs: {
    readonly shape: 'feet' | 'skirt';
    readonly length: number;
    readonly width: number;
  };
  /** Each arm's barrel, or null where the arm is empty. */
  readonly arms: PerArm<BarrelLook | null>;
  /** The head, a square this size at the front of the body, or null for none. */
  readonly head: number | null;
  /** The back part, a block behind the body, or null for none. */
  readonly back: { readonly length: number; readonly width: number } | null;
  /** Which parts are offline, and drawn dark. */
  readonly offline: Offline;
}

/** How the parts a build has fitted are drawn, with `offline` ones dark. */
export function lookOf(build: Build, content: Content, offline: Offline): MechLook {
  const barrel = (id: string | null): BarrelLook | null => {
    if (id === null) return null;
    const arm = partOf(content, id, 'arm');
    return { length: arm.barrelLength, width: arm.barrelWidth };
  };
  return {
    size: partOf(content, build.core, 'core').look.size,
    legs: partOf(content, build.legs, 'legs').look,
    arms: { leftArm: barrel(build.leftArm), rightArm: barrel(build.rightArm) },
    head: build.head === null ? null : partOf(content, build.head, 'head').look.size,
    back: build.back === null ? null : partOf(content, build.back, 'back').look,
    offline: { ...offline },
  };
}
