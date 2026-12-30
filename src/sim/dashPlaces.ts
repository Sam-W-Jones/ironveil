import type { MechStats } from './build';
import type { Muzzle } from './patterns';
import { GEAR_SLOTS } from './slots';
import { stepsIn } from './time';
import type { GunSettings } from './weapon';
import type { World } from './world';

/** Roll call: an echo comes from every place you have dashed from in the last few seconds. */

/** Remembers where a dash began, for as long as any arm goes by it. */
export function noteDash({ player, tuning }: World, { guns }: MechStats): void {
  const { dashes } = player.gear;
  const ms = Math.max(0, ...GEAR_SLOTS.map((slot) => guns[slot]?.echoesFromMs ?? 0));
  for (const place of dashes) place.age += 1;
  while (dashes.length > 0 && dashes[0].age > stepsIn(ms)) dashes.shift();
  if (ms === 0 || player.dash.age !== 0) return;
  dashes.push({ x: player.prevX, y: player.prevY, age: 0 });
  while (dashes.length > tuning.together.mostEchoes) dashes.shift();
}

/** Where a volley's echo comes from: where it was fired, or each of those places, turned to where it was aimed. */
export function echoPlaces({ player }: World, gun: GunSettings, muzzle: Muzzle): Muzzle[] {
  const { dashes } = player.gear;
  if (gun.echoesFromMs === undefined || dashes.length === 0) return [muzzle];
  const { target } = muzzle;
  return dashes.map(({ x, y }) => ({
    ...muzzle,
    ...{ x, y, reach: 0 },
    facing: target ? Math.atan2(target.y - y, target.x - x) : muzzle.facing,
  }));
}
