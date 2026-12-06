/**
 * The smallest blocks a room may have, in pixels. The content schemas enforce
 * it for rooms.
 */
export const MIN_BLOCK_SIZE = 16;

/**
 * The farthest anything moves before collision is checked again: half the
 * thinnest block, so a point that lands inside one is still nearer the side
 * it came in by. Round bodies also keep each pass under their radius (see
 * moveBody in player.ts).
 */
export const MAX_MOVE_PER_PASS = MIN_BLOCK_SIZE / 2;
