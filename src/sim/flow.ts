import type { Point, Rect } from '../data/schemas';
import type { Arena } from './arena';
import { touchesSolid } from './bullets';
import { FLOW_CELL_SIZE } from './limits';
import { isClear } from './sight';

/**
 * The way round cover (plan, Phase 4). A coarse grid over the room says, for
 * every cell, how many cells away you are for a body of one size. It is
 * filled outward from your cell, and only when you enter another one or the
 * room changes, so many enemies share one search. A body then heads for the
 * farthest cell along its way that it can go straight to, which cuts the
 * corners a grid would make it walk.
 */

/** The grid for one size of body. */
interface Field {
  readonly radius: number;
  /** 1 where a body this size does not fit. */
  readonly blocked: Uint8Array;
  /** Cells from yours, or -1 where there is no way. */
  readonly steps: Int32Array;
  /** The cells reached so far while it is being filled. */
  readonly queue: Int32Array;
  /** The cell it was filled from. */
  goal: number;
}

export interface Flow {
  /** The room the fields are for. */
  arena: Arena | null;
  cols: number;
  rows: number;
  /** One for each size of body that has asked, by radius. */
  readonly fields: Map<number, Field>;
}

/** How many cells ahead a body looks for one it can go straight to. */
const LOOK_AHEAD = 12;

export function createFlow(): Flow {
  return { arena: null, cols: 0, rows: 0, fields: new Map() };
}

/**
 * Where a body of `radius` at `from` should head to reach `goal` round the
 * cover, or the goal itself when nothing is in the way or no way is known.
 */
export function wayTo(flow: Flow, from: Point, goal: Point, radius: number, arena: Arena): Point {
  // A hair smaller than it is, since a body may rest against the cover beside it.
  const slim = Math.max(0, radius - 0.5);
  if (isClear(from, goal, slim, arena)) return goal;
  const field = fieldFor(flow, goal, radius, arena);
  let cell = nearestCell(flow, field, from);
  if (cell < 0) return goal;
  let best = middle(flow, cell, arena);
  for (let ahead = 0; ahead < LOOK_AHEAD; ahead++) {
    const next = downhill(flow, field, cell, arena);
    if (next < 0) break;
    cell = next;
    const to = middle(flow, cell, arena);
    if (!isClear(from, to, slim, arena)) break;
    best = to;
  }
  return best;
}

/** The field for bodies of this size, filled from the goal's cell. */
function fieldFor(flow: Flow, goal: Point, radius: number, arena: Arena): Field {
  if (flow.arena !== arena) {
    if (!openUp(flow, arena)) {
      flow.cols = Math.max(1, Math.ceil(arena.floor.w / FLOW_CELL_SIZE));
      flow.rows = Math.max(1, Math.ceil(arena.floor.h / FLOW_CELL_SIZE));
      flow.fields.clear();
    }
    flow.arena = arena;
  }
  let field = flow.fields.get(radius);
  if (!field) {
    field = createField(flow, radius, arena);
    flow.fields.set(radius, field);
  }
  const cell = cellOf(flow, goal, arena);
  if (field.goal !== cell) {
    field.goal = cell;
    fill(flow, field, goal, arena);
  }
  return field;
}

/**
 * Takes in a room that is the last one with some crates gone, as a crate
 * breaking makes: only the cells near them change, so each field is mended
 * where they stood and filled again from its goal, not made from nothing.
 * Returns false for any other room.
 */
function openUp(flow: Flow, arena: Arena): boolean {
  const before = flow.arena;
  if (!before || before.walls !== arena.walls || before.floor !== arena.floor) return false;
  if (arena.cover.some((block) => !before.cover.includes(block))) return false;
  const gone = before.cover.filter((block) => !arena.cover.includes(block));
  for (const field of flow.fields.values()) {
    for (const rect of gone) mend(flow, field, rect, arena);
    // Its steps are for the way it was.
    field.goal = -1;
  }
  return true;
}

/** Works out again which cells a body of this field's size fits in, where `rect` was. */
function mend(flow: Flow, field: Field, rect: Rect, arena: Arena): void {
  const { floor } = arena;
  const reach = field.radius + FLOW_CELL_SIZE;
  const last = (edge: number, from: number, count: number): number =>
    Math.min(count - 1, Math.floor((edge - from) / FLOW_CELL_SIZE));
  const first = (edge: number, from: number): number =>
    Math.max(0, Math.floor((edge - from) / FLOW_CELL_SIZE));
  for (
    let row = first(rect.y - reach, floor.y);
    row <= last(rect.y + rect.h + reach, floor.y, flow.rows);
    row++
  ) {
    for (
      let col = first(rect.x - reach, floor.x);
      col <= last(rect.x + rect.w + reach, floor.x, flow.cols);
      col++
    ) {
      const cell = row * flow.cols + col;
      const { x, y } = middle(flow, cell, arena);
      field.blocked[cell] = touchesSolid(x, y, field.radius, arena) ? 1 : 0;
    }
  }
}

function createField(flow: Flow, radius: number, arena: Arena): Field {
  const cells = flow.cols * flow.rows;
  const blocked = new Uint8Array(cells);
  for (let cell = 0; cell < cells; cell++) {
    const { x, y } = middle(flow, cell, arena);
    if (touchesSolid(x, y, radius, arena)) blocked[cell] = 1;
  }
  return {
    radius,
    blocked,
    steps: new Int32Array(cells),
    queue: new Int32Array(cells),
    goal: -1,
  };
}

/** Counts the cells outward from the goal's, breadth first. */
function fill(flow: Flow, field: Field, goal: Point, arena: Arena): void {
  const { cols, rows } = flow;
  const { steps, queue, blocked } = field;
  steps.fill(-1);
  const start = nearestFree(flow, field, goal, arena);
  if (start < 0) return;
  steps[start] = 0;
  queue[0] = start;
  let length = 1;
  for (let k = 0; k < length; k++) {
    const cell = queue[k];
    const col = cell % cols;
    for (let way = 0; way < 4; way++) {
      if (way === 0 && cell < cols) continue;
      if (way === 1 && col === cols - 1) continue;
      if (way === 2 && cell >= cols * (rows - 1)) continue;
      if (way === 3 && col === 0) continue;
      const next =
        way === 0 ? cell - cols : way === 1 ? cell + 1 : way === 2 ? cell + cols : cell - 1;
      if (steps[next] >= 0 || blocked[next]) continue;
      steps[next] = steps[cell] + 1;
      queue[length] = next;
      length += 1;
    }
  }
}

/**
 * The free cell nearest the goal, which may be closer to cover than a bigger
 * body can come. -1 in a room with none.
 */
function nearestFree(flow: Flow, field: Field, goal: Point, arena: Arena): number {
  if (!field.blocked[field.goal]) return field.goal;
  let best = -1;
  let least = Infinity;
  for (let cell = 0; cell < field.blocked.length; cell++) {
    if (field.blocked[cell]) continue;
    const { x, y } = middle(flow, cell, arena);
    const squared = (x - goal.x) ** 2 + (y - goal.y) ** 2;
    if (squared >= least) continue;
    least = squared;
    best = cell;
  }
  return best;
}

/**
 * The body's own cell, or the one beside it nearest to you when its own is too close to cover to count.
 * Of cells as many steps off, the nearer to you in a straight line wins, here and in `downhill`: a
 * choice that never depends on where the body is, so two ways round that tie are not taken in turn.
 */
function nearestCell(flow: Flow, field: Field, from: Point): number {
  const arena = flow.arena as Arena;
  const own = cellOf(flow, from, arena);
  if (field.steps[own] >= 0) return own;
  const { cols, rows } = flow;
  const col = own % cols;
  const row = Math.floor(own / cols);
  let best = -1;
  for (let r = Math.max(0, row - 2); r <= Math.min(rows - 1, row + 2); r++) {
    for (let c = Math.max(0, col - 2); c <= Math.min(cols - 1, col + 2); c++) {
      const cell = r * cols + c;
      if (field.steps[cell] < 0) continue;
      if (best >= 0 && !isNearer(flow, field, cell, best, arena)) continue;
      // Not one on the other side of a thin block.
      if (!isClear(from, middle(flow, cell, arena), Math.max(0, field.radius - 1), arena)) continue;
      best = cell;
    }
  }
  return best;
}

/** Whether cell `a` is better to head for than `b`: fewer steps from you, or as many and nearer to you. */
function isNearer(flow: Flow, field: Field, a: number, b: number, arena: Arena): boolean {
  if (field.steps[a] !== field.steps[b]) return field.steps[a] < field.steps[b];
  const goal = middle(flow, field.goal, arena);
  const gap = (cell: number): number => {
    const at = middle(flow, cell, arena);
    return (at.x - goal.x) ** 2 + (at.y - goal.y) ** 2;
  };
  return gap(a) < gap(b);
}

/** The neighbour one step nearer you (the nearer to you of two, if so), or -1 on your own cell. */
function downhill(flow: Flow, field: Field, cell: number, arena: Arena): number {
  const { cols, rows } = flow;
  const wanted = field.steps[cell] - 1;
  if (wanted < 0) return -1;
  const col = cell % cols;
  let best = -1;
  const consider = (next: number): void => {
    if (field.steps[next] !== wanted) return;
    if (best < 0 || isNearer(flow, field, next, best, arena)) best = next;
  };
  if (cell >= cols) consider(cell - cols);
  if (col < cols - 1) consider(cell + 1);
  if (cell < cols * (rows - 1)) consider(cell + cols);
  if (col > 0) consider(cell - 1);
  return best;
}

function cellOf({ cols, rows }: Flow, { x, y }: Point, { floor }: Arena): number {
  const col = Math.min(cols - 1, Math.max(0, Math.floor((x - floor.x) / FLOW_CELL_SIZE)));
  const row = Math.min(rows - 1, Math.max(0, Math.floor((y - floor.y) / FLOW_CELL_SIZE)));
  return row * cols + col;
}

function middle({ cols }: Flow, cell: number, { floor }: Arena): Point {
  return {
    x: floor.x + ((cell % cols) + 0.5) * FLOW_CELL_SIZE,
    y: floor.y + (Math.floor(cell / cols) + 0.5) * FLOW_CELL_SIZE,
  };
}
