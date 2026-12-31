import type { Point } from '../data/schemas';
import { circleMeetsArc, halfArc } from './arc';
import type { MechStats } from './build';
import { isPhantom, removeBullet } from './bullets';
import { flare } from './gear';
import { barrelEnd } from './mounts';
import { GEAR_SLOTS, type GearSlot } from './slots';
import { STEPS_PER_SECOND, stepsIn } from './time';
import { giveBack, takeIn, type Taken } from './turned';
import type { GunSettings } from './weapon';
import type { World } from './world';

/**
 * A head that takes in what is fired at you (Phase 12: a head's `intake`).
 * While the trigger is free, every enemy bullet that comes near enough in front
 * of you is taken in, up to as many as it holds. While the trigger is held they
 * come back out where you point, as yours, the last in first. A gun that
 * gathers them has them wait for its next shot instead.
 */
export interface IntakeSettings {
  readonly radius: number;
  /** Half of its arc, in radians, either side of the aim. */
  readonly half: number;
  readonly holds: number;
  readonly outPerSecond: number;
  /** Half of what they scatter over, in radians. */
  readonly scatter: number;
}

export interface Intake {
  readonly held: Taken[];
  /** Whether it was drawing them in, in the last step. */
  open: boolean;
  /** How much of the next one to come out is due. */
  due: number;
  /** Where the last few were taken from, newest last, and how many steps ago: for the drawing. */
  readonly gulps: { readonly x: number; readonly y: number; age: number }[];
}

export const createIntake = (): Intake => ({ held: [], open: false, due: 0, gulps: [] });

export function emptyIntake(intake: Intake): void {
  intake.held.length = 0;
  intake.gulps.length = 0;
  intake.due = 0;
  intake.open = false;
}

/** The settings, from the numbers a head has. */
export const intakeOf = (head: {
  readonly radius: number;
  readonly arcDeg: number;
  readonly holds: number;
  readonly outPerSecond: number;
  readonly scatterDeg: number;
}): IntakeSettings => ({
  ...{ radius: head.radius, half: halfArc(head.arcDeg), holds: head.holds },
  ...{ outPerSecond: head.outPerSecond, scatter: halfArc(head.scatterDeg) },
});

/** Takes in or gives back for one step. It runs last before the hits, as a shield does. */
export function stepIntake(
  world: World,
  stats: MechStats,
  firing: boolean,
  aimAt: Point | null,
): void {
  const { player, tuning } = world;
  const { intake } = player.strange;
  const { held, gulps } = intake;
  for (const gulp of gulps) gulp.age += 1;
  while (gulps.length > 0 && gulps[0].age > stepsIn(tuning.strange.gulpMs)) gulps.shift();
  const settings = stats.intake;
  if (!settings) {
    emptyIntake(intake);
    return;
  }
  intake.open = !firing && held.length < settings.holds;
  if (!firing) intake.due = 0;
  const mouth = GEAR_SLOTS.filter((slot) => stats.guns[slot]?.gathers);
  if (mouth.length > 0) {
    const fired = mouth.find((slot) => player.weapon.guns[slot].sinceShot === 0);
    if (fired) blast(world, fired, stats.guns[fired]!);
  } else if (firing) letOut(world, settings, aimAt);
  if (intake.open) swallow(world, settings);
}

/**
 * Lets out all of it with a shot (what a coupling sets on a gun as `gathers`):
 * spread evenly over its arc from that gun's barrel, each as fast as it is.
 */
function blast(world: World, slot: GearSlot, gun: GunSettings): void {
  const { player, tuning } = world;
  const { held } = player.strange.intake;
  if (held.length === 0 || !gun.gathers) return;
  const { shotAngle } = player.weapon.guns[slot];
  const { x, y } = barrelEnd(player, slot, gun, shotAngle, tuning.arms);
  const half = halfArc(gun.gathers.spreadDeg);
  flare(world, 'blunderbuss', { x, y }, held.length, shotAngle);
  held.forEach((taken, k) => {
    const share = (k + 0.5) / held.length - 0.5;
    giveBack(world, taken, x, y, shotAngle + 2 * half * share);
  });
  held.length = 0;
}

function swallow(world: World, { radius, half, holds }: IntakeSettings): void {
  const { player, enemyBullets: theirs, tally } = world;
  const { held, gulps } = player.strange.intake;
  const { x, y, aim } = player;
  const arc = { x, y, reach: radius, heading: aim, half };
  // From the end, so the bullet a removal moves into slot i has been checked.
  for (let i = theirs.count - 1; i >= 0 && held.length < holds; i--) {
    // A phantom goes through it as it goes through you.
    if (isPhantom(theirs, i)) continue;
    if (!circleMeetsArc(theirs.x[i], theirs.y[i], theirs.radius[i], arc)) continue;
    held.push(takeIn(theirs, i));
    gulps.push({ x: theirs.x[i], y: theirs.y[i], age: 0 });
    removeBullet(theirs, i);
    tally.strange.gulps += 1;
  }
}

function letOut(world: World, settings: IntakeSettings, aimAt: Point | null): void {
  const { player, tuning, tally, rng } = world;
  const { intake } = player.strange;
  const { held } = intake;
  if (held.length === 0) return;
  intake.due += settings.outPerSecond / STEPS_PER_SECOND;
  const { headAhead } = tuning.arms;
  const { x, y, aim } = player;
  const from = { x: x + Math.cos(aim) * headAhead, y: y + Math.sin(aim) * headAhead };
  const far = aimAt !== null && Math.hypot(aimAt.x - x, aimAt.y - y) >= tuning.arms.convergeMin;
  const facing = far ? Math.atan2(aimAt.y - from.y, aimAt.x - from.x) : aim;
  for (; intake.due >= 1 && held.length > 0; intake.due -= 1) {
    const angle = facing + (rng.next() * 2 - 1) * settings.scatter;
    giveBack(world, held.pop()!, from.x, from.y, angle);
    tally.strange.givesBack += 1;
  }
}
