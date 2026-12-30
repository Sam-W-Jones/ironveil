import { describe, expect, it } from 'vitest';
import { touchesSolid } from '../../src/sim/bullets';
import { arrivalAt } from '../../src/sim/doors';
import { FLOW_CELL_SIZE } from '../../src/sim/limits';
import { SIDES } from '../../src/sim/map';
import { clearRun, isClear } from '../../src/sim/sight';
import { tuningSpec } from '../../src/config/tuning';
import { buildArena } from '../../src/sim/arena';
import {
  arenaOf,
  brokenSets,
  content,
  fightRooms,
  flowCells,
  NEW_LAYOUTS,
  pieces,
  rooms,
  standable,
  SURE_GAP,
  TURNS,
  turnName,
  WALKERS,
} from './layoutKit';

/**
 * Where bodies can go in a layout (plan, Phase 9): with all of its crates and
 * with none, every set between, and turned each way.
 */

/** The bosses of a sector, which walk in their own rooms. */
function bossRadii(sectorId: string): number[] {
  const sector = content.sectors.find(({ id }) => id === sectorId)!;
  const words = JSON.stringify(content.encounters.get(sector.bossEncounterId)).split('"');
  return words.flatMap((word) => {
    const def = content.enemies.get(word);
    return def?.rank === 'boss' ? [def.radius] : [];
  });
}

/** What walks in a layout: the common bodies, and in a boss room, its sector's boss. */
function bodiesIn(id: string): number[] {
  const room = content.rooms.get(id)!;
  if (!room.kinds.includes('boss')) return [...WALKERS];
  const sectors = content.sectors.filter(({ rooms: list }) => list.includes(id));
  return [...WALKERS, ...sectors.flatMap(({ id: sector }) => bossRadii(sector))];
}

describe('what a body can stand on', () => {
  it.each(rooms.map((room) => [room.id, room] as const))(
    'in %s is one piece for every size of body, with all of its crates and with none',
    (id, room) => {
      for (const radius of bodiesIn(id)) {
        for (const broken of [[], (room.crates ?? []).map((_, i) => i)]) {
          for (const turn of [TURNS[0], TURNS[3]]) {
            const arena = arenaOf(room, turn, broken);
            const { cols, rows, fits } = standable(arena, radius, 10);
            const found = pieces(cols, rows, fits);
            const name = `radius ${radius}, ${broken.length} broken, ${turnName(turn)}`;
            expect(found.length, name).toBe(1);
            // And the place the mech starts is on it.
            const { x, y } = room.playerStart;
            const start =
              Math.round((y - arena.floor.y) / 10) * cols + Math.round((x - arena.floor.x) / 10);
            expect(fits[start] === 1 || turn !== TURNS[0], name).toBe(true);
          }
        }
      }
    },
  );

  it.each(fightRooms.map((room) => [room.id, room] as const))(
    'in %s is one piece for the grid of flow.ts too, for every set of crates and every turn',
    (_, room) => {
      for (const turn of TURNS) {
        for (const broken of brokenSets(room)) {
          const arena = arenaOf(room, turn, broken);
          for (const radius of WALKERS) {
            const { cols, rows, free } = flowCells(arena, radius);
            const found = pieces(cols, rows, free);
            expect(found.length, `radius ${radius}, ${broken}, ${turnName(turn)}`).toBe(1);
          }
        }
      }
    },
  );

  it.each(fightRooms.map((room) => [room.id, room] as const))(
    'in %s is never somewhere flow.ts cannot place a body that stands there',
    (_, room) => {
      for (const turn of [TURNS[0], TURNS[3]]) {
        for (const broken of [[], (room.crates ?? []).map((_, i) => i)]) {
          const arena = arenaOf(room, turn, broken);
          for (const radius of [WALKERS[0], WALKERS[WALKERS.length - 1]]) {
            const { cols, rows, free } = flowCells(arena, radius);
            const here = standable(arena, radius, 10);
            let lost = 0;
            for (let cell = 0; cell < here.fits.length; cell++) {
              if (!here.fits[cell]) continue;
              const at = here.at(cell);
              const col = Math.min(cols - 1, Math.floor((at.x - arena.floor.x) / FLOW_CELL_SIZE));
              const row = Math.min(rows - 1, Math.floor((at.y - arena.floor.y) / FLOW_CELL_SIZE));
              // The cell it is in, or one within two of it that it can see: nearestCell in flow.ts.
              let found = false;
              for (let r = Math.max(0, row - 2); r <= Math.min(rows - 1, row + 2) && !found; r++) {
                for (let c = Math.max(0, col - 2); c <= Math.min(cols - 1, col + 2); c++) {
                  if (!free[r * cols + c]) continue;
                  const middle = {
                    x: arena.floor.x + (c + 0.5) * FLOW_CELL_SIZE,
                    y: arena.floor.y + (r + 0.5) * FLOW_CELL_SIZE,
                  };
                  if (isClear(at, middle, Math.max(0, radius - 1), arena)) found = true;
                }
              }
              if (!found) lost += 1;
            }
            expect(lost, `radius ${radius}, ${turnName(turn)}`).toBe(0);
          }
        }
      }
    },
  );
});

describe('the gaps flow.ts takes a body through', () => {
  /** Two blocks `gap` apart, in a room whose grid sits `shift` px off them, and whether the free cells of a body join across the gap. */
  function joins(gap: number, shift: number, radius: number): boolean {
    const arena = buildArena({
      id: 'gap',
      width: 400 + shift,
      height: 300,
      wallThickness: 24,
      cover: [
        { x: 100 + shift, y: 24, w: 40, h: 120 },
        { x: 100 + shift, y: 144 + gap, w: 40, h: 132 - gap },
      ],
      playerStart: { x: 300, y: 150 },
    });
    const { cols, rows, free } = flowCells(arena, radius);
    return pieces(cols, rows, free).length === 1;
  }

  it('is certain from 2r + the cell, and fails only between 2r and that, depending on where the grid falls', () => {
    for (const radius of WALKERS) {
      for (let gap = 2; gap <= 90; gap++) {
        const results = Array.from({ length: FLOW_CELL_SIZE }, (_, shift) =>
          joins(gap, shift, radius),
        );
        if (gap >= SURE_GAP(radius))
          expect(results, `gap ${gap}, radius ${radius}`).not.toContain(false);
        // A gap too narrow for the body shuts it, however the grid falls.
        if (gap < 2 * radius) expect(results, `gap ${gap}, radius ${radius}`).not.toContain(true);
      }
    }
  });

  it('is more than any layout asks: no gap between blocks, or a block and a wall, is under 80 px but for none', () => {
    const widest = Math.max(...WALKERS);
    expect(SURE_GAP(widest)).toBeLessThanOrEqual(80);
    for (const room of rooms.filter(({ kinds }) => !kinds.includes('bay'))) {
      for (const broken of brokenSets(room)) {
        const { cover, floor } = arenaOf(room, TURNS[0], broken);
        const gaps: number[] = [];
        cover.forEach((block, i) => {
          gaps.push(block.x - floor.x, block.y - floor.y);
          gaps.push(floor.x + floor.w - block.x - block.w, floor.y + floor.h - block.y - block.h);
          for (const other of cover.slice(i + 1)) {
            const dx = Math.max(other.x - block.x - block.w, block.x - other.x - other.w, 0);
            const dy = Math.max(other.y - block.y - block.h, block.y - other.y - other.h, 0);
            gaps.push(Math.hypot(dx, dy));
          }
        });
        for (const gap of gaps) {
          expect(gap === 0 || gap >= SURE_GAP(widest), `${room.id}: ${gap} px`).toBe(true);
        }
      }
    }
  });
});

describe('the play in a layout', () => {
  const biggest = tuningSpec.player.bodyRadius.value;

  it.each(fightRooms.map((room) => [room.id, room] as const))(
    '%s opens each door onto open floor, whatever turn it has',
    (_, room) => {
      for (const turn of TURNS) {
        for (const broken of [[], (room.crates ?? []).map((_, i) => i)]) {
          const arena = arenaOf(room, turn, broken);
          const { arriveInset } = tuningSpec.run;
          for (const side of SIDES) {
            const at = arrivalAt(arena, side, arriveInset.value);
            const inward =
              side === 'north'
                ? Math.PI / 2
                : side === 'south'
                  ? -Math.PI / 2
                  : side === 'west'
                    ? 0
                    : Math.PI;
            expect(touchesSolid(at.x, at.y, biggest, arena), side).toBe(false);
            // Straight ahead of the door there is floor: for every layout, more than the strip
            // it keeps clear, and for the new ones a good way more.
            const ahead = clearRun(at, inward, biggest, 400, arena);
            const least = NEW_LAYOUTS.includes(room.id) ? 150 : 100;
            expect(ahead, `${side} ${turnName(turn)}`).toBeGreaterThanOrEqual(least);
          }
        }
      }
    },
  );

  const NEAR = 280;

  it.each(NEW_LAYOUTS.map((id) => [id, content.rooms.get(id)!] as const))(
    '%s has something to hide behind within a dash or two of anywhere, with no crate left',
    (_, room) => {
      const arena = arenaOf(
        room,
        TURNS[0],
        (room.crates ?? []).map((_, i) => i),
      );
      const here = standable(arena, biggest, 20);
      let worst = 0;
      for (let cell = 0; cell < here.fits.length; cell++) {
        if (!here.fits[cell]) continue;
        const { x, y } = here.at(cell);
        const nearest = Math.min(
          ...arena.cover.map((b) =>
            Math.hypot(Math.max(b.x - x, 0, x - b.x - b.w), Math.max(b.y - y, 0, y - b.y - b.h)),
          ),
        );
        worst = Math.max(worst, nearest);
      }
      expect(worst).toBeLessThanOrEqual(NEAR);
    },
  );

  it.each(fightRooms.map((room) => [room.id, room] as const))(
    '%s has no corner that shots cannot reach, with all of its crates and with none',
    (_, room) => {
      for (const broken of [[], (room.crates ?? []).map((_, i) => i)]) {
        const arena = arenaOf(room, TURNS[0], broken);
        const here = standable(arena, biggest, 60);
        const spots = [...here.fits.keys()].filter((cell) => here.fits[cell]).map(here.at);
        let least = 1;
        for (const from of spots) {
          const seen = spots.filter((to) => to !== from && isClear(from, to, 5, arena)).length;
          least = Math.min(least, seen / (spots.length - 1));
        }
        // In view of one place in thirty-three, at the least: a corner of a maze, but no pocket.
        expect(least, `${broken.length} broken`).toBeGreaterThan(0.03);
      }
    },
  );
});
