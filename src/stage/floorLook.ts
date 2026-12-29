import { Color } from 'three';
import type { Tuning } from '../config/tuning';
import { currentSector } from '../sim/runState';
import type { World } from '../sim/world';

/**
 * The floor's colours, with some of the sector's own mixed in. Only the hue
 * changes: every sector is as dark as the last, so bullets stand out alike.
 */
export function floorLook(world: World): Tuning['floor'] {
  const { floor, fixtures } = world.tuning;
  if (!world.run) return floor;
  const tint = new Color(currentSector(world, world.run).floorTint);
  const share = fixtures.sectorTint;
  return {
    ...floor,
    baseColor: tinted(floor.baseColor, tint, share),
    litColor: tinted(floor.litColor, tint, share),
  };
}

function tinted(colour: string, tint: Color, share: number): string {
  const own = new Color(colour);
  const other = tint.clone().multiplyScalar(brightness(own) / Math.max(1e-6, brightness(tint)));
  return `#${own.lerp(other, share).getHexString()}`;
}

const brightness = ({ r, g, b }: Color): number => 0.2126 * r + 0.7152 * g + 0.0722 * b;
