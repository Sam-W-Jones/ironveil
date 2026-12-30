import type { SectorLight } from '../data/schemas';
import { currentSector } from '../sim/runState';
import type { World } from '../sim/world';

/** The sandbox's light: just what the debug panel says, and no lamp. */
export const PLAIN_LIGHT: SectorLight = {
  key: 1,
  keyColor: '#fff6ee',
  heightDeg: 50,
  rim: 1,
  reflections: 1,
  floor: 1,
  lamp: 0,
};

/** The light of the sector the world is in. */
export const sectorLight = (world: World): SectorLight =>
  world.run ? currentSector(world, world.run).light : PLAIN_LIGHT;
