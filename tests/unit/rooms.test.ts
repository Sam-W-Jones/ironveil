import { describe, expect, it } from 'vitest';
import { defaultTuning, tuningSpec } from '../../src/config/tuning';
import { loadBuiltInContent } from '../../src/data/content';
import type { Rect } from '../../src/data/schemas';
import { buildArena } from '../../src/sim/arena';
import { bodyFits } from '../../src/sim/body';
import { arrivalAt, zoneRect } from '../../src/sim/doors';
import { DOOR_CLEAR_DEPTH, DOOR_CLEAR_WIDTH } from '../../src/sim/limits';
import { SIDES } from '../../src/sim/map';

const content = loadBuiltInContent();
const templates = [...content.rooms.values()].map((room) => [room.id, room] as const);
const settings = defaultTuning().run;

/** Half of a body 32 px across: the mech is 28. */
const RADIUS = 16;
/** The grid the floor is walked on. Finer than any gap a body this size could miss. */
const GRID = 20;
/** The narrowest way between two blocks, or a block and a wall. */
const CORRIDOR = 80;

const holds = ({ x, y, w, h }: Rect, px: number, py: number): boolean =>
  px >= x && px <= x + w && py >= y && py <= y + h;

describe('the room templates', () => {
  it('are at least ten, larger than the view, with every kind among them', () => {
    expect(templates.length).toBeGreaterThanOrEqual(10);
    const { width, height } = defaultTuning().view;
    for (const [id, room] of templates) {
      expect(room.width, id).toBeGreaterThan(width);
      expect(room.height, id).toBeGreaterThan(height);
    }
    const kinds = new Set(templates.flatMap(([, room]) => room.kinds));
    expect([...kinds].sort()).toEqual(['bay', 'boss', 'elite', 'fight', 'start']);
  });

  it.each(templates)('%s has no closed pocket, and a way to every door', (_, room) => {
    const arena = buildArena(room);
    const cols = Math.floor(room.width / GRID);
    const rows = Math.floor(room.height / GRID);
    const free = new Set<number>();
    for (let row = 0; row <= rows; row++) {
      for (let col = 0; col <= cols; col++) {
        if (bodyFits({ x: col * GRID, y: row * GRID }, RADIUS, arena)) free.add(row * 1000 + col);
      }
    }
    const start =
      Math.round(room.playerStart.y / GRID) * 1000 + Math.round(room.playerStart.x / GRID);
    expect(free.has(start)).toBe(true);
    const reached = new Set([start]);
    for (const cell of reached) {
      for (const next of [cell - 1000, cell + 1, cell + 1000, cell - 1]) {
        if (free.has(next)) reached.add(next);
      }
    }
    expect(reached.size).toBe(free.size);
    for (const side of SIDES) {
      const zone = zoneRect(arena, side, settings);
      const inside = [...reached].filter((cell) =>
        holds(zone, (cell % 1000) * GRID, Math.floor(cell / 1000) * GRID),
      );
      expect(inside.length, side).toBeGreaterThan(0);
    }
  });

  it.each(templates)('%s has no corridor under 80 px', (_, room) => {
    const { cover, floor } = buildArena(room);
    const gaps: number[] = [];
    cover.forEach((block, i) => {
      gaps.push(
        block.x - floor.x,
        block.y - floor.y,
        floor.x + floor.w - block.x - block.w,
        floor.y + floor.h - block.y - block.h,
      );
      for (const other of cover.slice(i + 1)) {
        const dx = Math.max(other.x - block.x - block.w, block.x - other.x - other.w, 0);
        const dy = Math.max(other.y - block.y - block.h, block.y - other.y - other.h, 0);
        gaps.push(Math.hypot(dx, dy));
      }
    });
    // Blocks that touch are one block: a corner, or one that stands against a wall.
    for (const gap of gaps) expect(gap === 0 || gap >= CORRIDOR, `${gap} px`).toBe(true);
  });

  it.each(templates)('%s has room for the mech wherever it arrives', (_, room) => {
    const arena = buildArena(room);
    const { max } = tuningSpec.player.bodyRadius;
    expect(bodyFits(room.playerStart, max, arena)).toBe(true);
    const { arriveInset } = tuningSpec.run;
    for (const side of SIDES) {
      for (const inset of [arriveInset.min, arriveInset.max]) {
        expect(bodyFits(arrivalAt(arena, side, inset), max, arena), side).toBe(true);
      }
    }
  });
});

describe('the door sliders', () => {
  it('stay inside the floor that templates keep clear', () => {
    const { doorWidth, doorDepth, arriveInset } = tuningSpec.run;
    const { bodyRadius } = tuningSpec.player;
    expect(doorWidth.max).toBeLessThanOrEqual(DOOR_CLEAR_WIDTH);
    expect(doorDepth.max).toBeLessThanOrEqual(DOOR_CLEAR_DEPTH);
    expect(arriveInset.max + bodyRadius.max).toBeLessThanOrEqual(DOOR_CLEAR_DEPTH);
  });

  it('never put a door out of reach of the largest body, which cannot touch the wall with its centre', () => {
    expect(tuningSpec.run.doorDepth.min).toBeGreaterThan(tuningSpec.player.bodyRadius.max);
  });
});
