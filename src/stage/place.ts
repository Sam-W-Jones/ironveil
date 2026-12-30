import type { PlaceId } from '../data/modelIds';
import { currentSector } from '../sim/runState';
import type { World } from '../sim/world';

/** What the room you are in is built of. The sandbox's stands in the first sector. */
export const placeOf = (world: World): PlaceId =>
  world.run ? currentSector(world, world.run).place : 'yards';
