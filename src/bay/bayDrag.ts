/** What dragging on the empty middle has done to the mech's view. */
export interface Turn {
  /** Radians turned by dragging since the last reset. Never eased: the stage does that. */
  yaw: number;
  /** Radians tilted by dragging, kept between PITCH_MIN and PITCH_MAX. */
  pitch: number;
  /** The last drag's yaw step, in radians, for the stage's inertia once let go. */
  velocity: number;
  dragging: boolean;
}

export const PITCH_MIN = -0.1;
export const PITCH_MAX = 0.3;
/** Dragging up or down tilts the mech this much of what dragging across turns it. */
const PITCH_SHARE = 0.19;
/** A pointer held still this long before it is let go does not fling the mech. */
const STILL_MS = 80;

/** Lets a model that was flung go on turning, and come to rest, `dt` seconds on. */
export function coast(turn: Turn, dt: number): void {
  if (turn.dragging || Math.abs(turn.velocity) <= 0.0004) return;
  turn.yaw += turn.velocity * Math.min(1, dt * 60);
  turn.velocity *= Math.exp(-dt * 4);
}

/**
 * Turns `turn` as the pointer drags across `area`, by `perPixel()` radians
 * for each pixel. The listeners go when `signal` aborts.
 */
export function bindDrag(
  area: HTMLElement,
  turn: Turn,
  perPixel: () => number,
  signal: AbortSignal,
): void {
  let movedAt = 0;
  let last: { x: number; y: number } | null = null;
  area.addEventListener(
    'pointerdown',
    (event) => {
      if (event.button !== 0) return;
      last = { x: event.clientX, y: event.clientY };
      turn.dragging = true;
      turn.velocity = 0;
      area.setPointerCapture(event.pointerId);
      area.classList.add('grab');
    },
    { signal },
  );
  area.addEventListener(
    'pointermove',
    (event) => {
      if (!last) return;
      const dx = event.clientX - last.x;
      const dy = event.clientY - last.y;
      last = { x: event.clientX, y: event.clientY };
      movedAt = event.timeStamp;
      turn.velocity = dx * perPixel();
      turn.yaw += turn.velocity;
      turn.pitch = Math.min(
        PITCH_MAX,
        Math.max(PITCH_MIN, turn.pitch + dy * perPixel() * PITCH_SHARE),
      );
    },
    { signal },
  );
  const drop = (event: Event): void => {
    if (event.timeStamp - movedAt > STILL_MS) turn.velocity = 0;
    last = null;
    turn.dragging = false;
    area.classList.remove('grab');
  };
  area.addEventListener('pointerup', drop, { signal });
  area.addEventListener('pointercancel', drop, { signal });
  // A drag is not a click on whatever the game is behind.
  area.addEventListener('contextmenu', (event) => event.preventDefault(), { signal });
}
