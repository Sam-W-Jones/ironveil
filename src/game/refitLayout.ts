import type { Tuning } from '../config/tuning';
import type { Point } from '../data/schemas';
import { ARM_SIDE } from '../sim/arms';
import type { SlotName } from '../sim/build';
import { closingSteps, type Refit } from '../sim/refit';
import { stepsIn } from '../sim/time';
import type { MechLook } from './mechLook';

/**
 * Where things go on the refit screen, and how far through its motion it
 * is. The schematic is the mech drawn large and facing up, so its left arm
 * is on the left. Each slot has a box in one of two columns either side of
 * it, with a line to where its part attaches. Everything is in the view's
 * pixels.
 */

/** A rectangle by its top left corner. */
export interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/**
 * Which column (left or right) and row (top, middle or bottom) each slot's
 * box takes. Each is on the side of the mech its part is on, so the lines
 * cross the drawing as little as they can: the left arm and the left foot
 * on the left, the head at the top right, the back at the bottom.
 */
const BOX_PLACE: Readonly<Record<SlotName, { column: -1 | 1; row: -1 | 0 | 1 }>> = {
  leftArm: { column: -1, row: -1 },
  legs: { column: -1, row: 0 },
  back: { column: -1, row: 1 },
  head: { column: 1, row: -1 },
  rightArm: { column: 1, row: 0 },
  core: { column: 1, row: 1 },
};

/** The middle of the schematic. */
export function schematicCentre(settings: Tuning['refit'], view: Tuning['view']): Point {
  return { x: view.width / 2, y: settings.schematicY };
}

/** The schematic's turn: a quarter turn back from facing right, so it faces up. */
export const SCHEMATIC_ROTATION = -Math.PI / 2;

/** A point on the mech, facing right with its centre at 0, as drawn on the screen at this scale. */
export function onScreen(local: Point, centre: Point, scale: number): Point {
  // A quarter turn back takes (x, y) to (y, -x).
  return { x: centre.x + local.y * scale, y: centre.y - local.x * scale };
}

/** Where on the mech, facing right, a slot's line ends: on its part, or where an empty slot's part would go. */
export function attachPoint(slot: SlotName, look: MechLook, spread: number): Point {
  const half = look.size / 2;
  switch (slot) {
    case 'core':
      return { x: 0, y: 0 };
    case 'legs': {
      // The middle of the left foot, or of the skirt's edge past the body.
      const { shape, width } = look.legs;
      const outer = shape === 'feet' ? half + width : width / 2;
      return { x: 0, y: -(half + outer) / 2 };
    }
    case 'leftArm':
    case 'rightArm': {
      const barrel = look.arms[slot];
      return { x: barrel ? barrel.length / 2 : half / 2, y: ARM_SIDE[slot] * spread };
    }
    case 'head':
      return { x: half, y: 0 };
    case 'back':
      return { x: look.back ? -half - look.back.length / 2 : -half, y: 0 };
  }
}

/** The middle of a slot's part on the mech, facing right: where it is moved by. */
export function partCentre(slot: SlotName, look: MechLook, spread: number): Point {
  return slot === 'legs' ? { x: 0, y: 0 } : attachPoint(slot, look, spread);
}

/** A slot's box. */
export function slotBox(slot: SlotName, settings: Tuning['refit'], view: Tuning['view']): Box {
  const { column, row } = BOX_PLACE[slot];
  const centre = schematicCentre(settings, view);
  const { boxWidth: width, boxHeight: height } = settings;
  const x = column < 0 ? centre.x - settings.columnGap - width : centre.x + settings.columnGap;
  return { x, y: centre.y + row * settings.rowGap - height / 2, width, height };
}

/** Where a slot's line leaves its box: the middle of the side that faces the mech. */
export function boxAnchor(slot: SlotName, settings: Tuning['refit'], view: Tuning['view']): Point {
  const box = slotBox(slot, settings, view);
  const inner = BOX_PLACE[slot].column < 0 ? box.x + box.width : box.x;
  return { x: inner, y: box.y + box.height / 2 };
}

/** Where the part's name starts, at the top left, above the left column of boxes. */
export function headingPoint(settings: Tuning['refit'], view: Tuning['view']): Point {
  return { x: view.width / 2 - settings.columnGap - settings.boxWidth, y: settings.headingY };
}

/** How wide the heading's text may run: across both columns, short of the part drawn at its end. */
export function headingWidth(settings: Tuning['refit']): number {
  return 2 * (settings.columnGap + settings.boxWidth) - settings.boxHeight;
}

/** The middle of the part on the floor, drawn at the heading's right end, above the right column. */
export function iconPoint(settings: Tuning['refit'], view: Tuning['view']): Point {
  const half = settings.boxHeight / 2;
  return {
    x: view.width / 2 + settings.columnGap + settings.boxWidth - half,
    y: settings.headingY + half,
  };
}

/** The slot whose box is under this point, or null for none. */
export function slotAt(
  point: Point,
  slots: readonly SlotName[],
  settings: Tuning['refit'],
  view: Tuning['view'],
): SlotName | null {
  for (const slot of slots) {
    const { x, y, width, height } = slotBox(slot, settings, view);
    if (point.x >= x && point.x <= x + width && point.y >= y && point.y <= y + height) return slot;
  }
  return null;
}

/** Budget bar `index`, counted from the top. */
export function barBox(index: number, settings: Tuning['refit'], view: Tuning['view']): Box {
  const { barWidth: width, barHeight: height } = settings;
  return {
    x: view.width / 2 - width / 2,
    y: settings.barsY + index * settings.barGap,
    width,
    height,
  };
}

/** Eases a share from 0 to 1 in and out, so a motion starts and ends gently. */
export const ease = (share: number): number => share * share * (3 - 2 * share);

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

/**
 * The steps the screen has shown for, from a count of steps run, while
 * drawing `frac` of the way to the next step. The game draws one step
 * behind, as it does everything else, so the motion runs smoothly.
 */
const shownFor = (steps: number, frac: number): number => Math.max(0, steps - 1 + frac);

/**
 * How far open the screen is, from 0 to 1: it opens over the zoom's time,
 * and once it is closing, shuts over the same time at the end. The camera's
 * zoom and the screen's fade both follow it.
 */
export function openShare(refit: Refit, settings: Tuning['refit'], frac: number): number {
  const zoom = stepsIn(settings.zoomMs);
  const opening = zoom > 0 ? clamp01(shownFor(refit.age, frac) / zoom) : 1;
  const { ending } = refit;
  if (!ending) return opening;
  const left = closingSteps(ending, settings) - shownFor(ending.age, frac);
  const closing = zoom > 0 ? clamp01(left / zoom) : left > 0 ? 1 : 0;
  return Math.min(opening, closing);
}

/** How far a fitted part has slid onto the mech, from 0 to 1: 0 until a part is fitted. */
export function slideShare(refit: Refit, settings: Tuning['refit'], frac: number): number {
  const { ending } = refit;
  if (!ending || ending.slot === null) return 0;
  const slide = stepsIn(settings.slideMs);
  return slide > 0 ? clamp01(shownFor(ending.age, frac) / slide) : 1;
}
