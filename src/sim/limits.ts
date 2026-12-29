/**
 * The smallest blocks a room may have, in pixels. The content schemas enforce
 * it for rooms.
 */
export const MIN_BLOCK_SIZE = 16;

/**
 * The floor a room template keeps clear of cover in front of the middle of
 * every wall, where a door may be: this wide along the wall, and this deep
 * from it. The door sliders in runTuning.ts stay inside it.
 */
export const DOOR_CLEAR_WIDTH = 160;
export const DOOR_CLEAR_DEPTH = 140;

/** How far cover and walls keep from any other place a mech must stand: the start, the stands, the lift. */
export const ARRIVAL_CLEARANCE = 40;

/**
 * The farthest anything moves before collision is checked again: half the
 * thinnest block, so a point that lands inside one is still nearer the side
 * it came in by. Round bodies also keep each pass under their radius (see
 * moveBody in body.ts).
 */
export const MAX_MOVE_PER_PASS = MIN_BLOCK_SIZE / 2;

/**
 * How many bullets of each side can be alive at once. Their typed arrays are
 * this long, made once when the world is made. A bullet fired when the store
 * is full is not fired.
 */
export const MAX_ENEMY_BULLETS = 4096;
export const MAX_PLAYER_BULLETS = 1024;

/**
 * The most enemies a bullet may pass through (a pattern's `pierce`). Each
 * bullet remembers every enemy it has hit, in room for one more than this,
 * so it never hits the same one twice.
 */
export const MAX_PIERCE = 7;
export const HIT_MEMORY = MAX_PIERCE + 1;

/**
 * The side of the bullet grid's square cells, in pixels. It changes only how
 * fast the grid answers, never what it finds (see grid.test.ts).
 */
export const GRID_CELL_SIZE = 64;

/**
 * The most enemies alive at once. The count slider stays far below it; only
 * the debug panel's spawn button can reach it, and spawns past it are dropped.
 */
export const MAX_ENEMIES = 32;
