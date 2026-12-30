import type { PlaceId } from '../data/modelIds';
import type { Kit } from '../models/kit';
import { ModelRandom } from '../models/random';
import type { BlockSize } from './blocks';
import type { CoverForm } from './coverParts';
import { DEEP } from './coverFormsDeep';
import { HALLS } from './coverFormsHalls';
import { YARDS } from './coverFormsYards';

/** The shapes a block of cover may be: about square, long and thin, or broad enough to hold something big. */
export type CoverKind = 'small' | 'long' | 'large';
export type CoverSet = Readonly<Record<CoverKind, readonly CoverForm[]>>;

/** What stands about as cover in each kind of place (plan, Phase 9). Every kind has at least two forms. */
export const COVER_SETS: Readonly<Record<PlaceId, CoverSet>> = {
  yards: YARDS,
  halls: HALLS,
  deep: DEEP,
};

/** How much longer than wide a block is before it is a long one, and how broad and long, in kit units, a large one is. */
const LONG = 1.55;
const LARGE = { short: 1.9, long: 2.7 } as const;

/** What kind of block it is, by the size it is seen at. `stretch` is how much deeper it stands than that: see space.ts. */
export function kindOf({ width, depth }: BlockSize, stretch: number): CoverKind {
  const [short, long] = [width, depth / stretch].sort((a, b) => a - b);
  if (short >= LARGE.short && long >= LARGE.long) return 'large';
  return long / short >= LONG ? 'long' : 'small';
}

/** One way a block may look: which of its kind's forms, and the numbers its paints and small differences come from. */
export interface CoverLook {
  readonly form: number;
  readonly seed: number;
}

/**
 * Draws one block of cover. The origin is the middle of its foot, and its lid
 * is exactly as wide and deep as `size`, because the lid is what the
 * simulation's rectangle is drawn as. Everything under it may be set in.
 */
export function addCover(
  kit: Kit,
  place: PlaceId,
  size: BlockSize,
  stretch: number,
  look: CoverLook,
): void {
  const { width: w, depth: d, height } = size;
  const kind = kindOf(size, stretch);
  const forms = COVER_SETS[place][kind];
  const draw = forms[look.form % forms.length];
  // Forms are written along x. One that runs up the screen is turned, its end toward you.
  const end = kind !== 'small' && d / stretch > w;
  const random = new ModelRandom(look.seed);
  // The first numbers of near seeds are near each other.
  random.next();
  const block = end
    ? { length: d, depth: w, sx: stretch, sz: 1, height, end, random }
    : { length: w, depth: d, sx: 1, sz: stretch, height, end, random };
  if (end) kit.at([0, 0, 0], [0, -Math.PI / 2, 0], () => draw(kit, block));
  else draw(kit, block);
}
