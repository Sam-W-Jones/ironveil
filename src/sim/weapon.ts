import {
  addShotHeat,
  createHeat,
  isOverheated,
  stepHeat,
  type Heat,
  type HeatSettings,
} from './heat';
import { createEmitter, isFiring, type Emitter } from './patterns';
import type { EveryNth } from './everyNth';
import type { GrindSettings } from './grind';
import type { PaintSettings } from './paint';
import type { MeleeDefs } from '../data/meleeSchemas';
import { createMelee, isMeleeBusy, type MeleeState } from './melee';
import type { HandSettings } from './hands';
import type { OrbitSettings } from './orbits';
import type { SinkSettings } from './sinks';
import { NO_DASH, type DashNow, type OnDash } from './onDash';
import { climbed, rampRate, type RampSettings } from './ramp';
import type { ShieldSettings } from './shield';
import { createSweep, type Sweep, type SweepSettings } from './sweep';
import { GEAR_SLOTS, perSlot, type GearSlot, type PerSlot } from './slots';
import { stepsIn } from './time';

/** The slots an arm may be in, its own two first, left before right. All fire from the left button. */
export { GEAR_SLOTS as ARM_SLOTS, type GearSlot as ArmSlot, type PerSlot as PerArm };

/** How a charged arm charges: see ArmPartSchema in armSchemas.ts. */
export interface ChargeSettings {
  readonly fullMs: number;
  readonly minMs: number;
  readonly fullDamage: number;
  /** The pattern a full charge fires instead of the arm's own. */
  readonly full?: string;
  /** Held this much longer once it is full, it goes off by itself. Left out, it waits for ever. */
  readonly holdMs?: number;
}

/** How a gun that spins up does it: its fire rate climbs from a share of the full one. */
export interface SpinSettings {
  /** How long the trigger must be held for the full rate. */
  readonly upMs: number;
  /** How long it takes to come to rest again. */
  readonly downMs: number;
  /** The share of its fire rate it has at rest. */
  readonly startShare: number;
}

/** An arm's gun, or its blade, shield or other melee use, from its part (see gunOf in partStats.ts). */
export interface GunSettings extends MeleeDefs {
  /** The pattern each shot fires, from patterns.json. Left out for a blade and a shield. */
  readonly patternId?: string;
  /** Shots, or sweeps, a second while the trigger is held: a charged arm's most. */
  readonly fireRate: number;
  /** Heat each shot or sweep adds: a charged arm's at full charge. */
  readonly heatPerShot: number;
  /** How far out from the arm's mount its shots start. */
  readonly barrelLength: number;
  /** Null for an arm that fires while the trigger is held. */
  readonly charge: ChargeSettings | null;
  /** Whether each shot is a single bullet of the pattern, as an offline arm's are. */
  readonly single: boolean;
  /** Left out for an arm that has its full fire rate at once. */
  readonly spin?: SpinSettings;
  /** For an arm that aims and fires by itself: how far it can see. */
  readonly auto?: {
    readonly range: number;
    /** How many drones: each shoots a different enemy if there is one. */
    readonly count: number;
    /** For a drone sent out to where you aim: how far from you it may go. See drones.ts. */
    readonly sent?: { readonly leash: number };
  };
  /** For an arm whose volleys are fired again: how long after. See echoes.ts. */
  readonly echoMs?: number;
  /** For a blade: what each sweep does. */
  readonly sweep?: SweepSettings;
  /** For a shield: what it stops. */
  readonly shield?: ShieldSettings;
  /** How far each shot or sweep throws the mech back, in pixels: see kick.ts. */
  readonly kick?: number;
  /** For an arm that fires another pattern every so many shots: see everyNth.ts. */
  readonly every?: EveryNth;
  /** For an arm that fires faster as it goes on: see ramp.ts. */
  readonly ramp?: RampSettings;
  /** For an arm that does something as you dash: see onDash.ts. */
  readonly onDash?: OnDash;
  /** For an arm that leaves you untouchable for this long after each shot or sweep: see lunge.ts. */
  readonly untouchedMs?: number;
  /** For a gun whose barrels cut bullets at full spin: see grind.ts. */
  readonly grind?: GrindSettings;
  /** For a gun that marks what you aim at, and fires at every mark when you let go: see paint.ts. */
  readonly paint?: PaintSettings;
  /** For a melee arm that works, whose hits stagger: how many plain hits each is worth to the guard. See meleeHit.ts. */
  readonly guards?: number;
  /** For a gun whose shots circle you, an arm that throws a point that draws things in, and one that is a hand of its own: see orbits.ts, sinks.ts and hands.ts. */
  readonly orbit?: OrbitSettings;
  readonly sink?: SinkSettings;
  readonly hand?: HandSettings;
  /** Whether each volley is fired behind the mech too, from the same place: see bothWays in mounts.ts. */
  readonly behind?: boolean;
}

/** One arm's trigger: when it may fire next, and the emitter its shots fire through. */
export interface Gun extends MeleeState {
  /**
   * Steps until the arm may fire again. While the trigger stays held it
   * keeps any fraction of a step left over, so 8 shots a second (one per 7.5
   * steps) come 8 and 7 steps apart in turn and average exactly 8.
   */
  reload: number;
  /** A charged arm's charge: steps the trigger has been held for it. 0 while not charging. */
  charge: number;
  readonly emitter: Emitter;
  /** How fast an arm that spins up is turning, from 0 at rest to 1 at its full fire rate. */
  spin: number;
  /** How far up its ramp an arm that has one is, from 0 to 1. */
  ramp: number;
  /** Shots since the last of its other pattern, for an arm that has one every so many. */
  shots: number;
  /** Whether the trigger holds up a shield, or keeps a weight swinging, a saw turning or a line taut. */
  up: boolean;
  /** A blade's last sweep. */
  readonly sweep: Sweep;
  /** Steps since its last shot, sweep or stopped bullet: 0 in the step it was. Null before the first. */
  sinceShot: number | null;
  /** The way that one went, in radians. */
  shotAngle: number;
  /** The enemies a painting arm has marked, by hurtId, oldest first: see paint.ts. */
  marks: number[];
  /** Steps until a painting arm may mark the next, once held. */
  markWait: number;
  /** Where a drone that is sent out is now, or null before it has flown: see drones.ts. */
  post: { x: number; y: number } | null;
}

/** The mech's weapons: a gun for each slot an arm may be in, and the heat they share. */
export interface Weapon {
  /** Shared by all of them: an overheat locks every one. */
  readonly heat: Heat;
  readonly guns: PerSlot<Gun>;
}

const createGun = (): Gun => ({
  reload: 0,
  charge: 0,
  emitter: createEmitter(),
  spin: 0,
  ramp: 0,
  shots: 0,
  up: false,
  sweep: createSweep(),
  ...createMelee(),
  sinceShot: null,
  shotAngle: 0,
  marks: [],
  markWait: 0,
  post: null,
});

export function createWeapon(): Weapon {
  return { heat: createHeat(), guns: perSlot(createGun) };
}

const NO_TARGETS = perSlot(() => false);

/**
 * Runs every trigger and the shared heat for one step, and says which arms
 * fire a shot in it, as the shot's charge: 0 for none, 1 for a full one. The
 * caller then starts their patterns. Each arm fires while the trigger is
 * held, at its own fire rate, or a charged arm when the trigger is let go,
 * unless the heat has locked the arms or the arm is still firing its last
 * shot's pattern. An empty arm (null) never fires. A shot adds its charge's
 * share of the arm's heat per shot. An arm that aims itself goes by
 * `targets`, whether it has one, and not by the trigger. A shield is held up
 * rather than fired: it never gives a shot. `dash` is what a dash does to
 * those that go by it. `scale` is how many times as fast the core and legs
 * make every arm fire now.
 *
 * They all go by the heat as it was at the start of the step, so none comes
 * first. If their shots together reach the capacity, they all fire, and then
 * the heat locks them all.
 */
export function pullTriggers(
  weapon: Weapon,
  held: boolean,
  guns: PerSlot<GunSettings | null>,
  heat: HeatSettings,
  targets: PerSlot<boolean> = NO_TARGETS,
  dash: DashNow = NO_DASH,
  scale = 1,
): PerSlot<number> {
  stepHeat(weapon.heat, heat);
  const locked = isOverheated(weapon.heat);
  const shots = perSlot(() => 0);
  for (const slot of GEAR_SLOTS) {
    // A painting arm marks while the trigger is held and fires when it is let go.
    const wanted = guns[slot]?.auto ? targets[slot] : held && !guns[slot]?.paint;
    shots[slot] = pullTrigger(weapon.guns[slot], wanted, locked, guns[slot], dash, scale);
  }
  for (const slot of GEAR_SLOTS) {
    const settings = guns[slot];
    if (shots[slot] === 0 || !settings) continue;
    addShotHeat(weapon.heat, settings.heatPerShot * shots[slot], heat, !settings.auto);
  }
  return shots;
}

/** Drops every arm's charge without firing it, as when the mech goes down. */
export function dropCharges({ guns }: Weapon): void {
  for (const slot of GEAR_SLOTS) guns[slot].charge = 0;
}

/** How charged each arm is, from 0 to 1. */
export const chargeShares = (weapon: Weapon, guns: PerSlot<GunSettings | null>): PerSlot<number> =>
  perSlot((slot) => chargeShare(weapon.guns[slot], guns[slot]));

/** How charged an arm is, from 0 to 1. Always 0 for an arm that does not charge. */
export function chargeShare(gun: Gun, settings: GunSettings | null): number {
  const charge = settings?.charge;
  return charge ? Math.min(1, gun.charge / stepsIn(charge.fullMs)) : 0;
}

/**
 * The damage of each bullet of a shot with this charge: a charged arm's
 * share of its full damage, at least 1, or the pattern's own otherwise.
 */
export function shotDamage(settings: GunSettings, patternDamage: number, share: number): number {
  const { charge } = settings;
  return charge ? Math.max(1, Math.round(charge.fullDamage * share)) : patternDamage;
}

/** Whether the trigger is held to keep an arm at something, and not to fire it. */
const isNeverFired = ({ shield, ball, saw }: GunSettings): boolean =>
  shield !== undefined || ball !== undefined || saw !== undefined;

/** The same, or it is fired and then held, as a hook is. */
const isHeldUp = (arm: GunSettings): boolean => isNeverFired(arm) || arm.hook !== undefined;

/** One arm's trigger for one step. Returns the shot's charge: 0 if it does not fire. */
function pullTrigger(
  gun: Gun,
  held: boolean,
  locked: boolean,
  settings: GunSettings | null,
  dash: DashNow,
  scale: number,
): number {
  if (gun.sinceShot !== null) gun.sinceShot += 1;
  if (gun.sweep.age !== null) gun.sweep.age += 1;
  gun.up = held && !locked && settings !== null && isHeldUp(settings);
  gun.spin = settings?.spin ? climbed(gun.spin, held && !locked, settings.spin) : 0;
  gun.ramp = settings?.ramp ? climbed(gun.ramp, held && !locked, settings.ramp) : 0;
  const busy = isFiring(gun.emitter) || isMeleeBusy(gun);
  const free = settings !== null && !isNeverFired(settings) && !locked && !busy;
  if (settings?.charge) {
    const filled = settings.onDash === 'charge' && dash.lasts;
    return pullCharged(gun, held, free, settings, settings.charge, filled, scale);
  }
  gun.charge = 0;
  const dashed = settings?.onDash === 'fire' && dash.begins;
  const fires = free && (dashed || (held && gun.reload <= 0));
  if (fires) {
    const rate = fireRateNow(settings, gun.spin) * rampRate(settings.ramp, gun.ramp) * scale;
    gun.reload += stepsIn(1000 / rate);
  }
  gun.reload -= 1;
  // A shot due part way through a step fires late, and the next one comes
  // that much sooner. Once the arm stops firing it simply waits, ready.
  if (!held || !free) gun.reload = Math.max(0, gun.reload);
  return fires ? 1 : 0;
}

/** An arm's fire rate with this much spin, from 0 to 1. One that does not spin up always has its full rate. */
export function fireRateNow({ fireRate, spin }: GunSettings, share: number): number {
  return spin ? fireRate * (spin.startShare + (1 - spin.startShare) * share) : fireRate;
}

/**
 * A charged arm's trigger for one step. Holding it charges the arm once it
 * is ready to fire; letting go fires, if it was held for at least minMs.
 * One that is `filled` has its full charge at once, and one that can only be
 * held for so long goes off by itself then. An overheat drops it.
 */
function pullCharged(
  gun: Gun,
  held: boolean,
  free: boolean,
  settings: GunSettings,
  charge: ChargeSettings,
  filled: boolean,
  scale: number,
): number {
  const ready = free && gun.reload <= 0;
  let share = 0;
  const { holdMs } = charge;
  const spent = holdMs !== undefined && gun.charge >= stepsIn(charge.fullMs + holdMs);
  if (held && ready && !spent) {
    gun.charge = filled ? Math.max(gun.charge, Math.ceil(stepsIn(charge.fullMs))) : gun.charge + 1;
  } else {
    if ((!held || spent) && ready && gun.charge > 0 && gun.charge >= stepsIn(charge.minMs)) {
      share = chargeShare(gun, settings);
      gun.reload += stepsIn(1000 / (settings.fireRate * scale));
    }
    gun.charge = 0;
  }
  gun.reload = Math.max(0, gun.reload - 1);
  return share;
}
