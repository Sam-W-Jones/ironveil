import type { Tuning } from '../config/tuning';
import { wordPx } from '../ui/wordsRule';
import type { MapPicture } from './runMap';

/** Where things sit in the HUD, in the view's pixels. Free of Phaser, so that the browser tests can use it. */

/**
 * The rows, from the top. The guard stands over the armour, as a hit goes to
 * it first, and is there only with an arm that can hold some. The last is for
 * what Q does, and is there only while it does something.
 */
export const HUD_ROWS = ['PARTS', 'GUARD', 'ARMOUR', 'HEAT', 'DASH', 'ABILITY'] as const;
export type HudRow = (typeof HUD_ROWS)[number];

export const hudRows = (ability: boolean, guard = false): readonly HudRow[] =>
  HUD_ROWS.filter((row) => (row !== 'ABILITY' || ability) && (row !== 'GUARD' || guard));

/** How large the HUD's own labels are: the HUD size sets it, and the Text setting where that asks for more. */
export const labelPx = ({ hud, words }: Pick<Tuning, 'hud' | 'words'>): number =>
  Math.max(hud.labelSize, hud.labelLeast * words.scale);
/** How much larger than the HUD size alone would have them: their rows and their column grow as much. */
const grown = (tuning: Pick<Tuning, 'hud' | 'words'>): number =>
  labelPx(tuning) / tuning.hud.labelSize;
/** The distance from one row to the next. */
export const rowStep = (tuning: Pick<Tuning, 'hud' | 'words'>): number =>
  tuning.hud.rowGap * grown(tuning);

/** The middle of a row. The last one stands on the bottom margin. */
export function rowY(tuning: Tuning, rows: readonly HudRow[], row: HudRow): number {
  const { hud, view } = tuning;
  const below = rows.length - 1 - rows.indexOf(row);
  return view.height - hud.margin - rowStep(tuning) * (below + 0.5);
}

/** The left end of every bar. */
export const barX = (tuning: Tuning): number =>
  tuning.hud.margin + tuning.hud.labelWidth * grown(tuning);

/** The left edge of the mark for slot `i`. */
export const markX = (tuning: Tuning, i: number): number =>
  barX(tuning) + i * (tuning.hud.slotSize + tuning.hud.slotGap);

/** Pip `i` of `pips`: they share the bar's width. */
export function pipSpan(tuning: Tuning, i: number, pips: number): { x: number; width: number } {
  const { barWidth, pipGap } = tuning.hud;
  const width = (barWidth - pipGap * (pips - 1)) / pips;
  return { x: barX(tuning) + i * (width + pipGap), width };
}

/** A rectangle in the view's pixels. */
export interface Box {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/** From the foot of one note about the parts to that of the next: each has a plate of its own, and they touch. */
export const noteStep = ({ hud, words }: Tuning): number =>
  plateHeight(wordPx(hud.labelSize, words));

/**
 * The dark backing under the rows shown, which reaches `shadePad` past them,
 * and over them for `notes` lines of notes about the parts.
 */
export function blockBox(tuning: Tuning, rows: readonly HudRow[], notes = 0): Box {
  const { hud, view } = tuning;
  const pad = hud.shadePad;
  const lifted = notes * noteStep(tuning);
  return {
    left: hud.margin - pad,
    top: view.height - hud.margin - rowStep(tuning) * rows.length - lifted - pad,
    right: barX(tuning) + hud.barWidth + pad,
    bottom: view.height - hud.margin + pad,
  };
}

/** The space for the prompt and the lines over it: right of the rows' backing, and of what reaches to `taken`, and inside the margin. */
export function footBox(tuning: Tuning, taken = 0): { left: number; right: number } {
  const { hud, view } = tuning;
  const left = Math.max(blockBox(tuning, HUD_ROWS).right, taken) + hud.shadePad;
  return { left, right: view.width - hud.margin };
}

/**
 * The middle of the lines at the foot, given the widest of them: the middle
 * of the view, or as near it as the rows and the edge allow.
 */
export function footX(tuning: Tuning, widest: number, taken = 0): number {
  const { left, right } = footBox(tuning, taken);
  const half = Math.min(widest, right - left) / 2;
  return Math.min(Math.max(tuning.view.width / 2, left + half), right - half);
}

/**
 * Where each line of a stack that grows upward from `bottom` stands: the
 * foot of the first, then of each above it, `gap` between.
 */
export function stackUp(bottom: number, heights: readonly number[], gap: number): number[] {
  const feet: number[] = [];
  let at = bottom;
  for (const height of heights) {
    feet.push(at);
    at -= height + gap;
  }
  return feet;
}

/**
 * The room along the top for the boss's bar and the cards, left of the map
 * (whose left edge is `mapLeft`, or Infinity with none): its left end and
 * width, as near the middle of the view as it fits.
 */
export function topSpan(
  { hud, view }: Tuning,
  mapLeft: number,
  wanted: number,
): { x: number; width: number } {
  const left = hud.margin;
  const right = Math.min(view.width - hud.margin, mapLeft - hud.shadePad);
  const width = Math.max(0, Math.min(wanted, right - left));
  const x = Math.min(Math.max(view.width / 2 - width / 2, left), right - width);
  return { x, width };
}

/** The top of the boss's bar: its name stands over it. */
export function bossBarY({ hud, runHud, words }: Tuning): number {
  return hud.margin + plateHeight(wordPx(runHud.promptSize, words)) + runHud.lineGap / 2;
}
/** The space between a sector's number and its name. */
export const BANNER_GAP = 2;

/**
 * The foot of a sector's or a boss's name, `large` tall, with the line over it, `small` tall. The pair keeps to
 * the top of the view, clear of its middle, and under the boss's bar with the notches on it.
 */
export function bannerFoot(tuning: Tuning, small: number, large: number): number {
  const { runHud, view, words } = tuning;
  const under = bossBarY(tuning) + runHud.bossHeight + 3;
  return Math.max(
    Math.min(view.height * 0.24 + large, view.height * words.topBand),
    under + small + BANNER_GAP + large,
  );
}
/** How tall a line of the HUD's lettering is, beside its size. */
const LINE = 1.25;
/** How far a plate reaches over and under its words, for words of this size. */
export const platePad = (size: number): number => Math.round(Math.round(size * 0.35) / 2);
/** How tall one line of words of this size is with its plate. */
export const plateHeight = (size: number): number => size * LINE + platePad(size) * 2;

/** A label that stands at a point, `width` across and with its top edge at `y`. */
export interface Tag {
  readonly x: number;
  readonly y: number;
  readonly width: number;
}

/**
 * Moves labels apart that would lie over one another, each `height` tall:
 * returns each one's y. Where they clash they step down from the highest,
 * and a label that stands clear of the rest stays where it is.
 */
export function spreadLabels(tags: readonly Tag[], height: number): number[] {
  const order = tags.map((_, i) => i).sort((a, b) => tags[a]!.y - tags[b]!.y || a - b);
  const out = tags.map(({ y }) => y);
  const placed: number[] = [];
  for (const i of order) {
    const tag = tags[i]!;
    // A step down can land on one placed before it, so it goes on until none clash.
    for (let moved = true; moved;) {
      moved = false;
      for (const j of placed) {
        const other = tags[j]!;
        const apart = Math.abs(tag.x - other.x) >= (tag.width + other.width) / 2;
        if (!apart && out[i]! < out[j]! + height && out[i]! > out[j]! - height) {
          out[i] = out[j]! + height;
          moved = true;
        }
      }
    }
    placed.push(i);
  }
  return out;
}

/**
 * Where labels stand so that each is wholly between 0 and `across`, as near
 * its place as that allows, and none lies over another. Give each its width
 * as drawn: the names of an elite's two traits are far longer than one's.
 */
export function standLabels(
  tags: readonly Tag[],
  height: number,
  across: number,
  pad: number,
): { readonly x: number; readonly y: number }[] {
  const kept = tags.map(({ x, y, width }) => {
    const half = (width + pad) / 2;
    return { x: Math.min(Math.max(x, half), across - half), y, width };
  });
  const ys = spreadLabels(kept, height);
  return kept.map(({ x }, i) => ({ x, y: ys[i]! }));
}

const meets = (a: Box, b: Box, gap = 0): boolean =>
  a.left < b.right + gap &&
  a.right > b.left - gap &&
  a.top < b.bottom + gap &&
  a.bottom > b.top - gap;

/**
 * Where a label `width` by `height` goes for a thing at (x, y): `drop` below
 * it, or else above it, or else beyond whatever is in the way, as near to it
 * as it can stand in a view `high` without lying on the `obstacles` or on the
 * thing. Returns its top edge, or null where there is no such spot.
 */
export function placeLabel(
  at: { x: number; y: number },
  width: number,
  height: number,
  drop: number,
  obstacles: readonly Box[],
  high = Infinity,
): number | null {
  const clear = (top: number): boolean =>
    top >= 0 &&
    top + height <= high &&
    !obstacles.some((box) =>
      meets({ left: at.x - width / 2, right: at.x + width / 2, top, bottom: top + height }, box),
    );
  const below = at.y + drop;
  const above = at.y - drop - height;
  if (clear(below)) return below;
  if (clear(above)) return above;
  const spots = obstacles
    .flatMap(({ top, bottom }) => [top - drop - height, bottom + drop])
    .filter((top) => (top >= below || top <= above) && clear(top))
    .sort((a, b) => Math.abs(a - below) - Math.abs(b - below));
  return spots[0] ?? null;
}

/**
 * The box moved as little as it takes to lie `inside`, `gap` clear of every
 * obstacle: the nearest such spot has each edge on one of theirs or where it
 * was, so those are all there are to try. Where there is none, it is only held inside.
 */
export function clearSpot(box: Box, obstacles: readonly Box[], inside: Box, gap: number): Box {
  const width = box.right - box.left;
  const height = box.bottom - box.top;
  const hold = (at: number, least: number, most: number): number =>
    Math.max(least, Math.min(at, most));
  const heldX = hold(box.left, inside.left, inside.right - width);
  const heldY = hold(box.top, inside.top, inside.bottom - height);
  const xs = [heldX, ...obstacles.flatMap(({ left, right }) => [left - gap - width, right + gap])];
  const ys = [heldY, ...obstacles.flatMap(({ top, bottom }) => [top - gap - height, bottom + gap])];
  const at = (left: number, top: number): Box => ({
    left,
    top,
    right: left + width,
    bottom: top + height,
  });
  let best = at(heldX, heldY);
  let least = Infinity;
  for (const left of xs) {
    if (left < inside.left - 1e-9 || left + width > inside.right + 1e-9) continue;
    for (const top of ys) {
      if (top < inside.top - 1e-9 || top + height > inside.bottom + 1e-9) continue;
      const moved = Math.hypot(left - box.left, top - box.top);
      if (moved >= least) continue;
      const spot = at(left, top);
      if (obstacles.some((other) => meets(spot, other, gap - 1e-6))) continue;
      best = spot;
      least = moved;
    }
  }
  return best;
}

/**
 * The map's backing, with the sector's name over it and the wave's under it:
 * from the left of the room's rooms, or of the name if that is wider, to the
 * edge of the view.
 */
export function mapBox(tuning: Tuning, picture: MapPicture, nameWidth: number): Box {
  const { hud, view } = tuning;
  const right = view.width - hud.margin;
  const left = Math.min(right - nameWidth, ...picture.cells.map(({ x }) => x));
  return {
    left: left - hud.shadePad,
    top: hud.margin - hud.shadePad,
    right: view.width,
    bottom: picture.bottom + labelPx(tuning) * LINE + hud.shadePad * 1.5,
  };
}
