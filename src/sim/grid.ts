import type { BulletStore } from './bullets';
import { GRID_CELL_SIZE } from './limits';

/**
 * A uniform grid over the room that sorts bullets by the square cell their
 * centre is in, so finding the bullets that touch a circle looks only at the
 * cells near it rather than at every bullet. It is rebuilt from scratch after
 * the bullets move each step, with a counting sort into flat typed arrays, so
 * it makes no garbage. A centre outside the room counts as being in the
 * nearest edge cell, so the grid never misses a bullet.
 */
export interface BulletGrid {
  readonly cellSize: number;
  readonly cols: number;
  readonly rows: number;
  /**
   * Where each cell's bullets start in `items`: cell c holds items
   * cellStart[c] up to, not including, cellStart[c + 1].
   */
  readonly cellStart: Int32Array;
  /** Bullet indexes, grouped by cell. */
  readonly items: Int32Array;
  /** Each bullet's cell, kept between the two halves of a build. */
  readonly cellOf: Int32Array;
  /**
   * The largest bullet radius at the last build. Searches reach this much
   * further, since a bullet in one cell can reach into the next.
   */
  maxRadius: number;
  /**
   * The farthest any bullet moved in its last step, as of the last build, so
   * a search for paths that crossed a point knows how far back to look.
   */
  maxStep: number;
}

/** A grid over a room of the given size, for a store of the given capacity. */
export function createBulletGrid(
  width: number,
  height: number,
  capacity: number,
  cellSize = GRID_CELL_SIZE,
): BulletGrid {
  const cols = Math.max(1, Math.ceil(width / cellSize));
  const rows = Math.max(1, Math.ceil(height / cellSize));
  return {
    cellSize,
    cols,
    rows,
    cellStart: new Int32Array(cols * rows + 1),
    items: new Int32Array(capacity),
    cellOf: new Int32Array(capacity),
    maxRadius: 0,
    maxStep: 0,
  };
}

/** Sorts the store's live bullets into the grid, replacing what it held. */
export function buildBulletGrid(grid: BulletGrid, bullets: BulletStore): void {
  const { cellStart, items, cellOf } = grid;
  const cells = grid.cols * grid.rows;
  cellStart.fill(0);
  let maxRadius = 0;
  let maxStepSquared = 0;
  // Count the bullets in each cell...
  for (let i = 0; i < bullets.count; i++) {
    const cell = cellRow(grid, bullets.y[i]) * grid.cols + cellCol(grid, bullets.x[i]);
    cellOf[i] = cell;
    cellStart[cell] += 1;
    maxRadius = Math.max(maxRadius, bullets.radius[i]);
    const dx = bullets.x[i] - bullets.prevX[i];
    const dy = bullets.y[i] - bullets.prevY[i];
    maxStepSquared = Math.max(maxStepSquared, dx * dx + dy * dy);
  }
  // ...turn the counts into where each cell ends...
  for (let cell = 1; cell < cells; cell++) cellStart[cell] += cellStart[cell - 1];
  cellStart[cells] = bullets.count;
  // ...then fill each cell from its end, which leaves cellStart at its start.
  // Going backwards keeps each cell's bullets in index order.
  for (let i = bullets.count - 1; i >= 0; i--) {
    cellStart[cellOf[i]] -= 1;
    items[cellStart[cellOf[i]]] = i;
  }
  grid.maxRadius = maxRadius;
  grid.maxStep = Math.sqrt(maxStepSquared);
}

/**
 * Finds the bullets that reach into a circle, as of the last build. It writes
 * their indexes into `out`, as many as fit, and returns how many it wrote.
 * Touching edges do not count.
 */
export function queryBulletGrid(
  grid: BulletGrid,
  bullets: BulletStore,
  x: number,
  y: number,
  radius: number,
  out: Int32Array,
): number {
  const reach = radius + grid.maxRadius;
  const colEnd = cellCol(grid, x + reach);
  const rowEnd = cellRow(grid, y + reach);
  let found = 0;
  for (let row = cellRow(grid, y - reach); row <= rowEnd; row++) {
    for (let col = cellCol(grid, x - reach); col <= colEnd; col++) {
      const cell = row * grid.cols + col;
      for (let k = grid.cellStart[cell]; k < grid.cellStart[cell + 1]; k++) {
        const i = grid.items[k];
        const dx = bullets.x[i] - x;
        const dy = bullets.y[i] - y;
        const touch = radius + bullets.radius[i];
        if (dx * dx + dy * dy >= touch * touch) continue;
        if (found === out.length) return found;
        out[found] = i;
        found += 1;
      }
    }
  }
  return found;
}

/** The column a point is in, or the nearest one when it is outside the grid. */
function cellCol(grid: BulletGrid, x: number): number {
  return Math.min(Math.max(Math.floor(x / grid.cellSize), 0), grid.cols - 1);
}

function cellRow(grid: BulletGrid, y: number): number {
  return Math.min(Math.max(Math.floor(y / grid.cellSize), 0), grid.rows - 1);
}
