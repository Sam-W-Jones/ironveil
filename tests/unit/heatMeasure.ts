import { defaultTuning, type Tuning } from '../../src/config/tuning';
import { loadBuiltInContent, type Content } from '../../src/data/content';
import type { HeatSettings } from '../../src/sim/heat';
import { mechStats, type Build } from '../../src/sim/build';
import { perSlot } from '../../src/sim/slots';
import {
  ARM_SLOTS,
  createWeapon,
  pullTriggers,
  shotDamage,
  type GunSettings,
} from '../../src/sim/weapon';
import { STEPS_PER_SECOND, stepsIn } from '../../src/sim/time';

/**
 * Measures what a gun or two deal in a stretch of time against one enemy that
 * every bullet hits (Phase 8): with the trigger held all the time, and with a
 * perfect hand that stops before the limit and starts again at the best
 * moment. It runs the real weapon and heat code, so it follows every rule and
 * number. Used by heat-ease.test.ts, which prints a table with HEAT_TABLE=1.
 */

/** How long a measure runs. */
export const MEASURE_SECONDS = 30;

/** An empty build around these parts: the plain legs and core, nothing else, unless given. */
export function buildOf(parts: Partial<Build>): Build {
  return {
    core: 'fission-core',
    legs: 'biped-legs',
    leftArm: null,
    rightArm: null,
    head: null,
    back: null,
    ...parts,
  };
}

/** What one shot of a gun deals to a single enemy, at this charge, if all of it hits. */
export function damageOfShot(
  content: Content,
  arm: string,
  gun: GunSettings,
  share: number,
): number {
  const part = content.parts.get(arm);
  if (part?.slot === 'arm' && part.sweep) return part.sweep.damage;
  if (gun.patternId === undefined) return 0;
  const pattern = content.patterns.get(gun.patternId)!;
  const per = pattern.bulletsPerVolley * pattern.volleys;
  const each = shotDamage(gun, pattern.damage, share);
  // A shell does its landing and all of its burst, as every bullet is taken to hit.
  const burst = pattern.burst ? content.patterns.get(pattern.burst) : undefined;
  const fragments = burst ? burst.bulletsPerVolley * burst.volleys * burst.damage : 0;
  const lob = pattern.lob ? pattern.lob.landDamage + fragments : 0;
  const volleys = gun.echoMs !== undefined ? 2 : 1;
  return (pattern.lob ? lob : per * each) * volleys;
}

/** How the trigger is worked: held down all the time, or by a hand that never overheats. */
export type Hand = { readonly kind: 'held' } | { readonly kind: 'eased'; readonly restart: number };

export interface Measure {
  /** Damage a second. */
  readonly rate: number;
  /** The share of the time the arms were locked. */
  readonly locked: number;
}

/** Plays a build's trigger for MEASURE_SECONDS and returns what it dealt. */
export let tweak: ((heat: HeatSettings) => HeatSettings) | null = null;
/** For trying rules out: changes every measure's heat settings, or none when null. */
export function tweakHeat(change: typeof tweak): void {
  tweak = change;
}

export function measure(
  content: Content,
  tuning: Tuning,
  build: Build,
  hand: Hand,
  seconds = MEASURE_SECONDS,
): Measure {
  const base = mechStats(build, content, tuning);
  const stats = tweak ? { ...base, heat: tweak(base.heat) } : base;
  const weapon = createWeapon();
  const { heat } = weapon;
  let damage = 0;
  let lockedSteps = 0;
  let resting = false;
  const steps = seconds * STEPS_PER_SECOND;
  const targets = perSlot(() => true);
  for (let step = 0; step < steps; step++) {
    let held = true;
    if (hand.kind === 'eased') {
      // The most one pull could add: a charged arm at full charge.
      let most = 0;
      for (const slot of ARM_SLOTS) {
        const gun = stats.guns[slot];
        if (gun && !gun.auto) most += gun.heatPerShot;
      }
      if (heat.value + most >= stats.heat.capacity) resting = true;
      else if (heat.value <= hand.restart) resting = false;
      held = !resting;
    }
    // A charged arm held for good would never fire: let go the step it is full.
    for (const slot of ARM_SLOTS) {
      const gun = stats.guns[slot];
      if (gun?.charge && weapon.guns[slot].charge >= stepsIn(gun.charge.fullMs)) held = false;
    }
    const shots = pullTriggers(weapon, held, stats.guns, stats.heat, targets);
    for (const slot of ARM_SLOTS) {
      const gun = stats.guns[slot];
      if (gun && shots[slot] > 0) damage += damageOfShot(content, build[slot]!, gun, shots[slot]);
    }
    if (heat.lockAge !== null) lockedSteps += 1;
  }
  return { rate: damage / seconds, locked: lockedSteps / steps };
}

/** The best a perfect hand deals: the best moment to start again, tried at every few heat. */
export function bestEased(content: Content, tuning: Tuning, build: Build): Measure {
  const base = mechStats(build, content, tuning);
  const stats = tweak ? { ...base, heat: tweak(base.heat) } : base;
  const { capacity, floor } = stats.heat;
  let best: Measure = { rate: 0, locked: 0 };
  for (let restart = floor; restart < capacity; restart += 2) {
    const result = measure(content, tuning, build, { kind: 'eased', restart });
    if (result.rate > best.rate) best = result;
  }
  return best;
}

/** What easing off gains over holding the trigger, as a ratio: 1.15 is 15% more. */
export function easeGain(content: Content, tuning: Tuning, build: Build): number {
  const held = measure(content, tuning, build, { kind: 'held' }).rate;
  return held > 0 ? Math.max(bestEased(content, tuning, build).rate, held) / held : 1;
}

export const freshContent = (): Content => loadBuiltInContent();
export const freshTuning = (): Tuning => defaultTuning();
