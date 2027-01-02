import {
  addShotHeat,
  createHeat,
  isOverheated,
  stepHeat,
  type Heat,
  type HeatSettings,
} from './heat';
import { createEmitter, isFiring, type Emitter } from './patterns';
import type { GunSettings } from './gunSettings';
import { createMelee, isMeleeBusy, type MeleeState } from './melee';
import { NO_DASH, type DashNow } from './onDash';
import { climbed, rampRate } from './ramp';
import { createSweep, type Sweep } from './sweep';
import { GEAR_SLOTS, perSlot, type GearSlot, type PerSlot, type SlotName } from './slots';
import { stepsIn } from './time';

/** The slots an arm may be in, its own two first, left before right. All fire from the left button. */
export { GEAR_SLOTS as ARM_SLOTS, type GearSlot as ArmSlot, type PerSlot as PerArm };
export type { GunNow, GunSettings, SpinSettings } from './gunSettings';

/** One arm's trigger: when it may fire next, and the emitter its shots fire through. */
export interface Gun extends MeleeState {
  /**
   * Steps until the arm may fire again. While the trigger stays held it
   * keeps any fraction of a step left over, so 8 shots a second (one per 7.5
   * steps) come 8 and 7 steps apart in turn and average exactly 8.
   */
  reload: number;
  /** Steps a press that came before the arm was ready is still kept for. */
  asked: number;
  /** Whether a dash has made its next shot a wide one. */
  wide: boolean;
  readonly emitter: Emitter;
  /** How fast an arm that spins up is turning, from 0 at rest to 1 at its full fire rate. */
  spin: number;
  /** How far up its ramp an arm that has one is, from 0 to 1. */
  ramp: number;
  /** Shots since the last of its other pattern, for an arm that has one every so many. */
  shots: number;
  /** Shots of its pattern so far, for a rack that throws some of them. */
  volleys: number;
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
  /** Whether the trigger was held in the last step, to tell a press by. */
  held: boolean;
}

const createGun = (): Gun => ({
  reload: 0,
  asked: 0,
  wide: false,
  emitter: createEmitter(),
  spin: 0,
  ramp: 0,
  shots: 0,
  volleys: 0,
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
  return { heat: createHeat(), guns: perSlot(createGun), held: false };
}

/** Has an arm just fitted in `slot` start afresh, or it would wait out the reload of the one it replaced. */
export function freshGun({ guns }: Weapon, slot: SlotName): void {
  for (const each of GEAR_SLOTS) if (each === slot) Object.assign(guns[each], createGun());
}

const NO_TARGETS = perSlot(() => false);

/**
 * Runs every trigger and the shared heat for one step, and says which arms
 * fire a shot in it. The caller then starts their patterns. Each arm fires in
 * the step the trigger is pressed, and again at its own fire rate while it is
 * held, unless the heat has locked the arms or the arm is still firing its last
 * shot's pattern. A press up to `pressMs` too soon is kept, and fires the
 * moment the arm is ready. An empty arm (null) never fires. An arm that aims
 * itself goes by `targets`, whether it has one, and not by the trigger. A shield
 * is held up rather than fired: it never gives a shot. `dash` is what a dash does
 * to those that go by it. `scale` is how many times as fast the core and legs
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
  pressMs = 0,
): Record<GearSlot, boolean> {
  stepHeat(weapon.heat, heat);
  const locked = isOverheated(weapon.heat);
  const press = held && !weapon.held ? Math.ceil(stepsIn(pressMs)) : 0;
  weapon.held = held;
  const shots = perSlot(() => false);
  for (const slot of GEAR_SLOTS) {
    const settings = guns[slot];
    const trigger = {
      held: wantsToFire(settings, held, targets[slot]),
      press: settings && goesByTrigger(settings) ? press : 0,
      locked,
    };
    shots[slot] = pullTrigger(weapon.guns[slot], trigger, settings, dash, scale);
  }
  for (const slot of GEAR_SLOTS) {
    const settings = guns[slot];
    if (shots[slot] && settings) {
      addShotHeat(weapon.heat, settings.heatPerShot, heat, !settings.auto);
    }
  }
  return shots;
}

/** Whether what an arm does is yours to ask for: it finds no target of its own, and nothing keeps it at rest. */
const goesByTrigger = ({ auto, now }: GunSettings): boolean => !auto && !now?.rests;

/** Whether an arm's trigger is held, by you or by itself. */
function wantsToFire(settings: GunSettings | null, held: boolean, sees: boolean): boolean {
  if (!settings || settings.now?.rests) return false;
  const { now, auto } = settings;
  if (now?.fires) return true;
  return auto ? sees : held;
}

/**
 * How far a slow arm is on its way back to ready, from 0 just after it has
 * fired to 1. Null for an arm that never has you wait.
 */
export const readyShare = (gun: Gun, settings: GunSettings | null): number | null =>
  settings?.ready === undefined
    ? null
    : 1 - Math.min(1, gun.reload / stepsIn(1000 / rateNow(settings, gun)));

/** The same for each arm. */
export const readyShares = (
  weapon: Weapon,
  guns: PerSlot<GunSettings | null>,
): PerSlot<number | null> => perSlot((slot) => readyShare(weapon.guns[slot], guns[slot]));

/** Whether the trigger is held to keep an arm at something, and not to fire it. */
const isNeverFired = ({ shield, ball, saw }: GunSettings): boolean =>
  shield !== undefined || ball !== undefined || saw !== undefined;

/** The same, or it is fired and then held, as a hook is. */
export const isHeldUp = (arm: GunSettings): boolean => isNeverFired(arm) || arm.hook !== undefined;

/** The trigger as one arm has it in a step. */
interface Trigger {
  readonly held: boolean;
  /** Steps a press that begins in this step is kept for, or 0 when none does. */
  readonly press: number;
  readonly locked: boolean;
}

/** One arm's trigger for one step. Returns whether it fires. */
function pullTrigger(
  gun: Gun,
  { held, press, locked: shut }: Trigger,
  settings: GunSettings | null,
  dash: DashNow,
  scale: number,
): boolean {
  const locked = shut && !settings?.now?.runsOn;
  if (gun.sinceShot !== null) gun.sinceShot += 1;
  if (gun.sweep.age !== null) gun.sweep.age += 1;
  gun.up = held && !locked && settings !== null && isHeldUp(settings);
  gun.spin = settings?.spin ? climbed(gun.spin, held && !locked, settings.spin) : 0;
  gun.ramp = settings?.ramp ? climbed(gun.ramp, held && !locked, settings.ramp) : 0;
  const busy = isFiring(gun.emitter) || isMeleeBusy(gun);
  const free = settings !== null && !isNeverFired(settings) && !locked && !busy;
  if (settings?.onDash !== 'ready') gun.wide = false;
  else if (dash.begins) {
    gun.reload = Math.min(0, gun.reload);
    gun.wide = true;
  }
  // A press a moment too soon is kept until the arm is ready for it.
  gun.asked = press > 0 ? press : Math.max(0, gun.asked - 1);
  const wanted = held || gun.asked > 0;
  const dashed = settings?.onDash === 'fire' && dash.begins;
  const fires = free && (dashed || (wanted && gun.reload <= 0));
  if (fires) {
    gun.asked = 0;
    gun.reload += beatOf(settings, gun, scale);
  }
  gun.reload -= 1;
  // A shot due part way through a step fires late, and the next one comes
  // that much sooner. Once the arm stops firing it simply waits, ready.
  if (!wanted || !free) gun.reload = Math.max(0, gun.reload);
  return fires;
}

/** Steps from one shot of an arm to the next. */
export const beatOf = (settings: GunSettings, gun: Gun, scale: number): number =>
  stepsIn(1000 / ((settings.now?.beat ?? rateNow(settings, gun)) * scale));

/** How many shots a second an arm fires with its spin and its ramp as far up as they are. */
export const rateNow = (
  settings: GunSettings,
  { spin, ramp }: Pick<Gun, 'spin' | 'ramp'>,
): number => fireRateNow(settings, spin) * rampRate(settings.ramp, ramp);

/** An arm's fire rate with this much spin, from 0 to 1. One that does not spin up always has its full rate. */
export function fireRateNow({ fireRate, spin }: GunSettings, share: number): number {
  return spin ? fireRate * (spin.startShare + (1 - spin.startShare) * share) : fireRate;
}
