import { stepsIn } from './time';

/**
 * Gliding legs (plan, Phase 2: the hover legs): rather than stopping dead
 * and starting at full speed, the mech speeds up and slows down. Legs that
 * walk have no glide, and their velocity is simply what the keys ask for.
 */
export interface GlideSettings {
  /** How long the legs take to reach full speed from a standstill, with a direction held. */
  readonly speedUpMs: number;
  /** How long they take to stop from full speed once no direction is held. */
  readonly slowDownMs: number;
}

/** A walking velocity, in pixels per second. */
export interface Velocity {
  vx: number;
  vy: number;
}

/**
 * Turns the velocity toward the one the input asks for: (moveX, moveY), of
 * length 1 at most, at `moveSpeed`. Without a glide it gets there at once.
 * With one, it changes by at most full speed over speedUpMs each step while
 * a direction is held, or full speed over slowDownMs while none is. So
 * turning round takes twice speedUpMs, passing through a standstill.
 */
export function steerVelocity(
  velocity: Velocity,
  moveX: number,
  moveY: number,
  moveSpeed: number,
  glide: GlideSettings | null,
): void {
  const targetX = moveX * moveSpeed;
  const targetY = moveY * moveSpeed;
  const held = moveX !== 0 || moveY !== 0;
  const steps = glide ? stepsIn(held ? glide.speedUpMs : glide.slowDownMs) : 0;
  const most = steps > 0 && moveSpeed > 0 ? moveSpeed / steps : Infinity;
  const gapX = targetX - velocity.vx;
  const gapY = targetY - velocity.vy;
  const gap = Math.hypot(gapX, gapY);
  if (gap <= most) {
    velocity.vx = targetX;
    velocity.vy = targetY;
  } else {
    velocity.vx += (gapX * most) / gap;
    velocity.vy += (gapY * most) / gap;
  }
}

/**
 * After a gliding step that was meant to move (dx, dy) but moved only
 * (movedX, movedY), as against a wall, keeps only the velocity that moved:
 * a glide does not press on into a block it has stopped against.
 */
export function stopAgainstBlocks(
  velocity: Velocity,
  dx: number,
  dy: number,
  movedX: number,
  movedY: number,
  perSecond: number,
): void {
  if (Math.abs(movedX) < Math.abs(dx) - BLOCKED) velocity.vx = movedX * perSecond;
  if (Math.abs(movedY) < Math.abs(dy) - BLOCKED) velocity.vy = movedY * perSecond;
}

/** How much shorter than asked a move must be, in pixels, to count as blocked. */
const BLOCKED = 1e-6;
