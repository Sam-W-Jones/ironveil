import type { PlaceId } from '../data/modelIds';
import type { Kit } from '../models/kit';
import { addCover, type BlockSize } from './blocks';

/**
 * What stands about as cover in each kind of place. The origin is the middle
 * of a block's foot, and its lid is exactly as wide and deep as `size`.
 * `seed` is the block's own, so that two blocks of one size need not match.
 */
export const COVER_FORMS: Readonly<
  Record<PlaceId, (kit: Kit, size: BlockSize, seed: number) => void>
> = {
  yards: addCover,
  halls: addCover,
  deep: addCover,
};
