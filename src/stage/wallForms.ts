import type { PlaceId } from '../data/modelIds';
import type { Kit } from '../models/kit';
import { addWall, type BlockSize } from './blocks';

/** The walls of each kind of place. The origin is the middle of a wall's foot. */
export const WALL_FORMS: Readonly<Record<PlaceId, (kit: Kit, size: BlockSize) => void>> = {
  yards: addWall,
  halls: addWall,
  deep: addWall,
};
