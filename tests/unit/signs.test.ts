import { describe, expect, it } from 'vitest';
import { PRIZE_IDS } from '../../src/data/schemas';
import { defaultTuning } from '../../src/config/tuning';
import { signSize } from '../../src/game/runMap';
import {
  isPaid,
  SIGN_PIECES,
  SIGN_WORDS,
  signColour,
  signOf,
  type SignId,
} from '../../src/game/signs';
import type { MapRoom } from '../../src/sim/map';
import type { RoomState } from '../../src/sim/runState';
import { contrast } from './colours';

const SIGNS = Object.keys(SIGN_PIECES) as SignId[];

/** How many of a sign's pieces a point is in. None of them has a dent. */
const piecesAt = (sign: SignId, x: number, y: number): number =>
  SIGN_PIECES[sign].filter((piece) => {
    const sides = piece.map((a, i) => {
      const b = piece[(i + 1) % piece.length]!;
      return (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x);
    });
    return sides.every((side) => side > 1e-9) || sides.every((side) => side < -1e-9);
  }).length;
const covers = (sign: SignId, x: number, y: number): boolean => piecesAt(sign, x, y) > 0;

/** How much of each pixel a shape covers when it is drawn `size` pixels across. */
function drawn(inside: (x: number, y: number) => boolean, size: number): number[] {
  const fine = 6;
  const pixels: number[] = [];
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      let hits = 0;
      for (let i = 0; i < fine * fine; i++) {
        const x = (col + ((i % fine) + 0.5) / fine) / (size / 2) - 1;
        const y = (row + (Math.floor(i / fine) + 0.5) / fine) / (size / 2) - 1;
        if (inside(x, y)) hits += 1;
      }
      pixels.push(hits / (fine * fine));
    }
  }
  return pixels;
}

const sum = (values: readonly number[]): number => values.reduce((a, b) => a + b, 0);
/** How unlike two drawings are: 0 is the same, and 1 is as much changed as the larger of them holds. */
const unlike = (a: readonly number[], b: readonly number[]): number =>
  sum(a.map((value, i) => Math.abs(value - b[i]!))) / Math.max(sum(a), sum(b));

const room = (over: Partial<MapRoom>): MapRoom =>
  ({ id: 1, kind: 'fight', grade: 1, prize: 'arms', doors: {}, ...over }) as MapRoom;
const state = (over: Partial<RoomState> = {}): RoomState => ({
  visited: false,
  cleared: false,
  floor: [],
  heaps: [],
  assayed: false,
  benchUsed: false,
  offers: [],
  crates: [],
  ...over,
});

describe('the signs', () => {
  it('are told apart by shape alone at 12 pixels, from each other and from the rings of salvage', () => {
    const pictures = new Map(
      SIGNS.map((sign) => [sign as string, drawn((x, y) => covers(sign, x, y), 12)]),
    );
    // The four tiers as salvageRings.ts draws them: a ring, two, a broken one and a wavering one.
    const { ringWidth, ringRadius, innerRing, gap } = defaultTuning().salvage;
    const thick = (ringWidth / ringRadius) * 1.6;
    const line = (r: number, radius = 1) => r < radius && r > radius * (1 - thick);
    const rings: Record<string, (r: number, turn: number) => boolean> = {
      civil: (r) => line(r),
      military: (r) => line(r) || line(r, innerRing),
      prototype: (r, turn) => line(r) && [0, 2.4, 4.6].every((at) => Math.abs(turn - at) > gap / 2),
      veil: (r, turn) => line(r) && (turn * 9) % (Math.PI * 2) < Math.PI * 1.6,
    };
    for (const [name, inside] of Object.entries(rings)) {
      const at = (x: number, y: number) => inside(Math.hypot(x, y), Math.atan2(y, x) + Math.PI);
      pictures.set(name, drawn(at, 12));
    }
    for (const [a, one] of pictures) {
      if (!SIGNS.includes(a as SignId)) continue;
      for (const [b, other] of pictures) {
        if (a !== b) expect(unlike(one, other), `${a} against ${b}`).toBeGreaterThan(0.5);
      }
    }
  });

  it('fill their square and stay inside it, and none is a mere speck', () => {
    for (const sign of SIGNS) {
      const corners = SIGN_PIECES[sign].flat();
      for (const { x, y } of corners) {
        expect(Math.max(Math.abs(x), Math.abs(y)), sign).toBeLessThanOrEqual(1.001);
      }
      const wide = Math.max(...corners.map(({ x }) => x)) - Math.min(...corners.map(({ x }) => x));
      expect(wide, sign).toBeGreaterThan(1.6);
      expect(sum(drawn((x, y) => covers(sign, x, y), 12)) / 144, sign).toBeGreaterThan(0.15);
    }
  });

  it('have pieces that do not overlap, so that a fading one has no bright patch', () => {
    for (const sign of SIGNS) {
      let twice = 0;
      for (let i = 0; i < 80 * 80; i++) {
        const [x, y] = [((i % 80) + 0.5) / 40 - 1, (Math.floor(i / 80) + 0.5) / 40 - 1];
        if (piecesAt(sign, x, y) > 1) twice += 1;
      }
      expect(twice / 6400, sign).toBeLessThan(0.002);
    }
  });

  it('are twelve pixels tall on the map in a window of 1280 by 720', () => {
    const tuning = defaultTuning();
    expect((signSize(tuning) * 1280) / tuning.view.width).toBeGreaterThanOrEqual(12);
  });

  it('stand out from the plate they are on', () => {
    const tuning = defaultTuning();
    const { background } = tuning.view;
    for (const sign of SIGNS) {
      const plate = sign === 'been' ? tuning.runHud.beenColor : background;
      expect(contrast(signColour(sign, tuning), plate), sign).toBeGreaterThan(3);
    }
    // The room you are in is pale, and its sign is dark.
    expect(contrast(background, tuning.runHud.hereColor)).toBeGreaterThan(3);
  });

  it('each have a word and a short line', () => {
    for (const sign of SIGNS) {
      const { word, line } = SIGN_WORDS[sign];
      expect(word.length, sign).toBeGreaterThan(0);
      expect(line.length, sign).toBeLessThanOrEqual(40);
    }
  });
});

describe('the sign of a room', () => {
  it('is what its fight pays until that is won, and then only that you have been there', () => {
    for (const prize of PRIZE_IDS) {
      expect(signOf(room({ prize }), state())).toBe(prize);
      // You can leave a room before its fight begins, and its prize still waits.
      expect(signOf(room({ prize }), state({ visited: true }))).toBe(prize);
      expect(signOf(room({ prize }), state({ visited: true, cleared: true }))).toBe('been');
      expect(isPaid(prize)).toBe(true);
    }
  });

  it('is its kind for an elite room, a boss and a bay', () => {
    for (const kind of ['elite', 'boss', 'bay'] as const) {
      expect(signOf(room({ kind, prize: null }), state())).toBe(kind);
    }
    expect(isPaid('elite')).toBe(true);
    expect(isPaid('boss') || isPaid('bay') || isPaid('been') || isPaid(null)).toBe(false);
  });

  it('keeps a bay until its bench is used and its offers are gone', () => {
    const bay = room({ kind: 'bay', prize: null });
    const left = { id: 1, partId: 'a', x: 0, y: 0, offline: false };
    const offer = { ...left, offer: true as const };
    expect(signOf(bay, state({ visited: true, floor: [offer] }))).toBe('bay');
    expect(signOf(bay, state({ visited: true, floor: [offer], benchUsed: true }))).toBe('bay');
    expect(signOf(bay, state({ visited: true, floor: [left] }))).toBe('bay');
    expect(signOf(bay, state({ visited: true, floor: [left], benchUsed: true }))).toBe('been');
  });

  it('says a start is where you have been, and nothing of a fight whose prize is not known', () => {
    expect(signOf(room({ kind: 'start', prize: null }), state({ visited: true }))).toBe('been');
    expect(signOf(room({ prize: null }), state())).toBeNull();
  });
});
