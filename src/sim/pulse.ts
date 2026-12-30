import { removeBullet, type BulletStore } from './bullets';
import { stepsIn } from './time';

/**
 * The pulse (plan, Phase 2: the back part): Q clears the enemy bullets near
 * the mech, then must recharge. The panic button.
 */
export interface PulseSettings {
  /** Enemy bullets reaching within this many pixels of the mech's centre are cleared. */
  readonly radius: number;
  /** From one pulse to the earliest next one. */
  readonly cooldownMs: number;
  /** Whether those it clears fly outward as yours: see turned.ts. */
  readonly turns?: boolean;
  /** How long the ring stays where it was made, for one that does: see wards.ts. */
  readonly staysMs?: number;
}

/** The pulse's timing, counted in whole steps like the dash's. */
export interface Pulse {
  /** Steps since the last pulse: 0 in the step it fires. Null before the first. */
  age: number | null;
}

export function createPulse(): Pulse {
  return { age: null };
}

/**
 * Starts a step for the pulse: ages the last one, then fires a new one if Q
 * was pressed, the mech has a pulse and it has recharged. A press while it
 * recharges does nothing. Returns whether it fires this step.
 */
export function stepPulse(
  pulse: Pulse,
  pressed: boolean,
  settings: Pick<PulseSettings, 'cooldownMs'> | null,
): boolean {
  if (pulse.age !== null) pulse.age += 1;
  if (!pressed || !settings) return false;
  if (pulse.age !== null && pulse.age < stepsIn(settings.cooldownMs)) return false;
  pulse.age = 0;
  return true;
}

/**
 * How far the pulse has recharged, between steps: from just above 0 after
 * it fires to 1 when a press would fire it in the next step, as dashCharge.
 */
export function pulseCharge(pulse: Pulse, settings: Pick<PulseSettings, 'cooldownMs'>): number {
  const cooldown = stepsIn(settings.cooldownMs);
  if (pulse.age === null || cooldown <= 0) return 1;
  return Math.min(1, (pulse.age + 1) / cooldown);
}

/**
 * Removes every bullet that reaches inside the circle of `radius` around
 * (x, y): any part of it, not only its centre. `take` is what is done with
 * each, which takes it out of the store. Returns how many it removed.
 */
export function clearBullets(
  bullets: BulletStore,
  x: number,
  y: number,
  radius: number,
  take: (i: number) => void = (i) => removeBullet(bullets, i),
): number {
  let cleared = 0;
  // From the end, so the bullet a removal moves into slot i has been checked.
  for (let i = bullets.count - 1; i >= 0; i--) {
    const reach = radius + bullets.radius[i];
    const dx = bullets.x[i] - x;
    const dy = bullets.y[i] - y;
    if (dx * dx + dy * dy >= reach * reach) continue;
    take(i);
    cleared += 1;
  }
  return cleared;
}
