import { Vector3 } from 'three';
import type { Tuning } from '../config/tuning';
import type { FightMarks } from './fightMarks';
import { markColour, type MarkLook } from './marks';
import { place, type Space } from './space';

const TAU = Math.PI * 2;
const SEGMENTS = 9;
/** The shares of a prototype's ring its three pieces take. */
const PIECES = [0.46, 0.34, 0.2];

const at = new Vector3();
const up = new Vector3(0, 1, 0);

/** The tiers a part can have, as parts.json spells them. */
export type Tier = 'civil' | 'military' | 'prototype' | 'veil';

/** The looks the rings and columns are drawn in. */
export interface RingLooks {
  readonly ring: MarkLook;
  readonly column: MarkLook;
}

/** Makes the looks again only when the ring's colour or width changes. */
export function ringLooks(): (colour: string, width: number) => RingLooks {
  let key = '';
  let looks: RingLooks | null = null;
  return (colour, width) => {
    const wanted = `${colour} ${width}`;
    if (!looks || key !== wanted) {
      key = wanted;
      looks = {
        ring: {
          colour: markColour(colour, 1.4),
          alpha: 1,
          soft: 0.6,
          hole: Math.max(0.01, 1 - width * 1.6),
          light: 0.5,
        },
        column: { colour: markColour(colour, 1.6), alpha: 1, soft: 1, light: 1 },
      };
    }
    return looks;
  };
}

/**
 * The ring round a part on the floor, whose form says its tier: a line for
 * civil, two for military, a broken ring for prototype and a wavering one
 * for the Veil-touched. All are the same pale blue. `turn` sets where a
 * broken ring is broken, so that no two match. Only the strength shows
 * whether a part is within reach.
 */
export function drawRing(
  marks: FightMarks,
  tier: Tier,
  where: { readonly x: number; readonly y: number },
  radius: number,
  looks: RingLooks,
  strength: number,
  turn: number,
  time: number,
  look: Tuning['salvage'],
): void {
  const { x, y } = where;
  const { ring } = looks;
  switch (tier) {
    case 'civil':
      marks.onFloor(x, y, radius, ring, strength);
      return;
    case 'military':
      marks.onFloor(x, y, radius, ring, strength);
      marks.onFloor(x, y, radius * look.innerRing, ring, strength);
      return;
    case 'prototype': {
      const room = TAU - PIECES.length * look.gap;
      let from = turn;
      for (const share of PIECES) {
        const span = room * share;
        marks.onFloorArc(x, y, from + span / 2, span / 2, radius, ring, strength);
        from += span + look.gap;
      }
      return;
    }
    case 'veil': {
      const span = TAU / SEGMENTS;
      for (let i = 0; i < SEGMENTS; i++) {
        const phase = time * look.waverRate + i * 1.9 + turn;
        const near = radius * (1 + look.waver * Math.sin(phase));
        const fade = 0.75 + 0.25 * Math.sin(phase * 0.7 + 1);
        marks.onFloorArc(x, y, turn + i * span, span * 0.4, near, ring, strength * fade);
      }
    }
  }
}

/** A faint column of light over a part, for the tiers that have one: prototype and Veil-touched. */
export function drawColumn(
  marks: FightMarks,
  tier: Tier,
  space: Space,
  where: { readonly x: number; readonly y: number },
  radius: number,
  looks: RingLooks,
  share: number,
  look: Tuning['salvage'],
): void {
  if (tier !== 'prototype' && tier !== 'veil') return;
  place(at, space, where.x, where.y, 0);
  marks.jet(at, up, look.columnPx, radius * 0.9, looks.column, look.columnAlpha * share);
}
