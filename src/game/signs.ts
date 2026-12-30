import type { Tuning } from '../config/tuning';
import type { Point, PrizeId } from '../data/schemas';
import type { MapRoom } from '../sim/map';
import type { RoomState } from '../sim/runState';

/**
 * The signs of what a room holds: one for each prize, and one each for an
 * elite room, a boss, a salvage bay and a room you have been in. The map, the
 * doors and the How to play page all draw them from here, so that one learnt
 * in one place is known in the rest.
 */
export type SignId = PrizeId | 'elite' | 'boss' | 'bay' | 'been';

/** A filled shape without a dent, so that whatever draws it needs no more than its corners. */
type Piece = readonly Point[];

const rect = (x0: number, y0: number, x1: number, y1: number): Piece => [
  { x: x0, y: y0 },
  { x: x1, y: y0 },
  { x: x1, y: y1 },
  { x: x0, y: y1 },
];
const shape = (...corners: (readonly [number, number])[]): Piece =>
  corners.map(([x, y]) => ({ x, y }));
/** The pieces turned an eighth of the way round, so that what points right points up and right. */
const leaning = (pieces: readonly Piece[]): Piece[] =>
  pieces.map((piece) =>
    piece.map(({ x, y }) => ({ x: (x + y) * Math.SQRT1_2, y: (y - x) * Math.SQRT1_2 })),
  );

/**
 * Each sign's pieces, in a square from -1 to 1 with y down. They are told
 * apart by outline alone, at 12 pixels across and in any one colour: a test
 * holds them to that. None is round, as the rings of salvage are.
 */
export const SIGN_PIECES: Readonly<Record<SignId, readonly Piece[]>> = {
  /** A gun. */
  arms: [
    rect(-1, -0.75, 1, -0.2),
    rect(-1, -0.2, -0.1, 0.1),
    shape([-0.92, 0.1], [-0.28, 0.1], [-0.42, 0.85], [-1, 0.85]),
  ],
  /** A body on two legs. */
  frame: [rect(-0.85, -0.95, 0.85, 0), rect(-0.85, 0, -0.3, 0.95), rect(0.3, 0, 0.85, 0.95)],
  /** Three rising bars, as of a signal. */
  systems: [rect(-1, 0.35, -0.5, 0.95), rect(-0.25, -0.3, 0.25, 0.95), rect(0.5, -0.95, 1, 0.95)],
  /** A wrench. */
  repair: leaning([
    rect(-1.14, -0.27, -0.2, 0.27),
    rect(-0.2, -0.72, 0.18, 0.72),
    rect(0.18, 0.28, 0.69, 0.72),
    rect(0.18, -0.72, 0.69, -0.28),
  ]),
  /** Two crates, for its two parts. */
  cache: [rect(-0.95, -0.95, -0.08, -0.08), rect(0.08, 0.08, 0.95, 0.95)],
  /** Three shards. */
  scrap: [
    shape([-1, -0.35], [-0.5, -1], [-0.1, -0.5], [-0.65, 0.15]),
    shape([0.25, -0.95], [1, -0.6], [0.6, 0.1], [0.15, -0.2]),
    shape([-0.7, 0.95], [-0.25, 0.2], [0.6, 0.45], [0.95, 0.95]),
  ],
  /** The four the map had first. */
  elite: [shape([0, -0.85], [1, 0.8], [-1, 0.8])],
  boss: [rect(-1, -0.55, 1, 0.55)],
  bay: [rect(-1, -0.22, 1, 0.22), rect(-0.22, -1, 0.22, -0.22), rect(-0.22, 0.22, 0.22, 1)],
  /** A tick. */
  been: [
    shape([-1, 0.05], [-0.65, -0.3], [-0.2, 0.15], [-0.2, 0.85]),
    shape([-0.2, 0.15], [0.7, -0.75], [1, -0.4], [-0.2, 0.85]),
  ],
};

/** What to call each, where there is room for words, and what it means in a line short enough to stand by a door. */
export const SIGN_WORDS: Readonly<
  Record<SignId, { readonly word: string; readonly line: string }>
> = {
  arms: { word: 'Arms', line: 'A part for an arm' },
  frame: { word: 'Frame', line: 'A core or legs' },
  systems: { word: 'Systems', line: 'A head or back part' },
  repair: { word: 'Repair', line: 'Mends a part, or all your armour' },
  cache: { word: 'Cache', line: 'Two parts, a longer fight' },
  scrap: { word: 'Scrap', line: 'Buys upgrades in the refit bay' },
  elite: { word: 'Elite', line: 'A harder fight, a choice of two parts' },
  boss: { word: 'Boss', line: 'The last fight of the sector' },
  bay: { word: 'Salvage bay', line: 'Parts on offer, and repairs' },
  been: { word: 'Been here', line: 'Nothing left' },
};

/** What a salvage bay's sign says where its bench mends parts but not armour (threat level 6). */
export const BAY_PARTS_ONLY = 'Parts on offer, and repairs to parts';

/** A sign's colour, over something dark. Its shape is what tells it apart. */
export function signColour(sign: SignId, { runHud: look, view }: Tuning): string {
  if (sign === 'elite' || sign === 'boss') return look.dangerColor;
  if (sign === 'bay') return look.bayColor;
  // On a plate filled in, as the map fills a room you have been in.
  return sign === 'been' ? view.background : look.prizeColor;
}

/** Whether what is behind a sign is a fight that pays. */
export const isPaid = (sign: SignId | null): boolean =>
  sign !== null && sign !== 'boss' && sign !== 'bay' && sign !== 'been';

/**
 * The sign of a room as it is now. What a fight paid no longer matters once it
 * is won, nor a bay with nothing left in it. Null for a fight whose prize is
 * not known.
 */
export function signOf(room: MapRoom, state: RoomState | undefined): SignId | null {
  if (state?.cleared || (state?.visited && isSpent(room, state))) return 'been';
  switch (room.kind) {
    case 'start':
      return 'been';
    case 'fight':
      return room.prize;
    default:
      return room.kind;
  }
}

/** Whether a salvage bay's bench has been used and its offers are gone. */
const isSpent = ({ kind }: MapRoom, { benchUsed, floor }: RoomState): boolean =>
  kind === 'bay' && benchUsed && !floor.some(({ offer }) => offer);
