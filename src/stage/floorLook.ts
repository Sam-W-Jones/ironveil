import { Color } from 'three';
import type { Tuning } from '../config/tuning';
import { currentSector } from '../sim/runState';
import type { World } from '../sim/world';
import { sectorLight } from './sectorLight';

/**
 * The floor's colours, with some of the sector's own mixed in, as bright as
 * the sector's light makes it. The tint itself changes only the hue.
 */
export function floorLook(world: World): Tuning['floor'] {
  const { floor, fixtures } = world.tuning;
  if (!world.run) return floor;
  const tint = new Color(currentSector(world, world.run).floorTint);
  const share = fixtures.sectorTint;
  const { floor: light } = sectorLight(world);
  return {
    ...floor,
    baseColor: tinted(floor.baseColor, tint, share, light),
    litColor: tinted(floor.litColor, tint, share, light),
  };
}

function tinted(colour: string, tint: Color, share: number, light: number): string {
  const own = new Color(colour);
  const other = tint.clone().multiplyScalar(brightness(own) / Math.max(1e-6, brightness(tint)));
  return `#${own.lerp(other, share).multiplyScalar(light).getHexString()}`;
}

const brightness = ({ r, g, b }: Color): number => 0.2126 * r + 0.7152 * g + 0.0722 * b;
