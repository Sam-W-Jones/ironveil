import { num, type NumberSpec } from './spec';

/**
 * How strong the launch's light and air are in each shot, as shares of the full strengths in
 * launchLookTuning.ts. A picture that holds still may be as bright as it likes. One that whips by
 * may not: light and dark going over the same place more than three times a second is a flicker
 * some eyes cannot bear, so there the light goes to what keeps its place. src/launch/levels.ts
 * reads this. Whatever a shot leaves out is at full strength in it.
 */
export type Level =
  /** The sun on the mech and the ship, the light at the camera's side, the one at its far side, and what the planet sends back. */
  | 'sun'
  | 'fill'
  | 'rim'
  | 'earthshine'
  /** How polished its armour is: a plate that turns fast flashes as it catches the light. */
  | 'shine'
  /** In the ship: the lamps by the sled, the work light over its back, and the rings' light on the mech. */
  | 'lamp'
  | 'work'
  | 'ring'
  /** The ship's windows. */
  | 'windows'
  /** The jets, the light its fire throws on it, and the one long flame behind it. */
  | 'flames'
  | 'glow'
  | 'plume'
  /** What flies in the air. */
  | 'sparks'
  | 'vapour'
  | 'streaks'
  /** How long the picture is open to a moving camera. */
  | 'shutter';

type Levels<K extends Level> = Readonly<Record<K, NumberSpec>>;
const levels = <K extends Level>(shares: Readonly<Record<K, number>>): Levels<K> =>
  Object.fromEntries(
    Object.entries(shares).map(([key, share]) => [key, num(share as number, 0, 3, 0.01, '')]),
  ) as Levels<K>;

export const launchShotSpec = {
  /** In the breech, as it is let down through the lamps' light: its plates glint as they turn. */
  launchLower: levels({
    ...{ lamp: 0.7, work: 0.6, ring: 0.73, shine: 0.35 },
    ...{ sparks: 0.8, vapour: 0.8 },
  }),
  /** There, as it stands, is clamped and is woken. */
  launchBreech: levels({
    ...{ lamp: 1, work: 0.7, ring: 0.73 },
    ...{ flames: 1, glow: 0.4, sparks: 0.8, vapour: 0.8 },
  }),
  /** The first of each close look there, after its cut: the light comes up on what the lens finds. */
  launchLooks: levels({
    ...{ lamp: 0.1, work: 0.1, ring: 0.73 },
    ...{ flames: 1, glow: 0.4, sparks: 0.8, vapour: 0.8 },
  }),
  /** Low along the deck, between its legs: the lamp behind them must not flicker through. */
  launchClamps: levels({ lamp: 0.7, work: 0.4, ring: 0.73, sparks: 0.8, vapour: 0.6 }),
  /** Up from an arm to the face: many plates go by close to the lens, and none of them may glare. */
  launchEyes: levels({ lamp: 0.7, work: 0.35, ring: 0.73, sparks: 0.8, vapour: 0.8 }),
  /** Then the doors part and the barrel's rings light one by one, up to the shot: they are flicker enough beside the lamps' halo, so its plates are dull. */
  launchRails: levels({
    ...{ lamp: 0.7, work: 1, ring: 0.73, shine: 0.4 },
    ...{ flames: 1, sparks: 0.4, vapour: 0.5 },
  }),
  /** The shot, from beside the rail. */
  launchPass: levels({ flames: 0.15, glow: 0.11, ring: 0.73, sparks: 0.4, vapour: 0.5 }),
  /** The ride down the barrel. */
  launchRide: levels({ flames: 0.15, glow: 0.11, ring: 0.73, sparks: 0.4, streaks: 0.3 }),
  /** Out of the muzzle, until its flash has faded: the camera holds still on the ship. */
  launchMuzzle: levels({
    ...{ sun: 0.2, fill: 0.6, rim: 0, windows: 1, shine: 0 },
    ...{ flames: 0.3, glow: 0.45, plume: 1, sparks: 1, vapour: 1, shutter: 0.5 },
  }),
  /** Then it whips round after the mech: the ship is dark behind the flash, and one long flame has the light. */
  launchBy: levels({
    ...{ sun: 0, fill: 0, rim: 0.4, earthshine: 1, windows: 0.15, shine: 0 },
    ...{ flames: 0.05, glow: 0.25, plume: 1 },
    ...{ sparks: 1, vapour: 0.5, streaks: 1.2, shutter: 0.8 },
  }),
  /** Over the edge: the sun lies along its plates as it goes over, and the planet is under it. */
  launchOver: levels({
    ...{ sun: 0.5, fill: 0.12, rim: 0.3, earthshine: 1, windows: 0.2, shine: 0.4 },
    ...{ flames: 0.6, glow: 0.5, plume: 1, sparks: 1, streaks: 0.9 },
  }),
  /** Down through the air: what burns round it has the light. */
  launchAir: levels({
    ...{ sun: 0.12, fill: 0.3, rim: 0.1, earthshine: 0.3, windows: 0, shine: 0 },
    ...{ flames: 0.5, glow: 0.5, plume: 1, sparks: 1, streaks: 0.9 },
  }),
  /** Out under the cloud, at night: most of it from the sky. It turns over there, and light from a side or from below would glare for an instant on each round of a jet. */
  launchUnder: levels({
    ...{ sun: 0, fill: 1.8, rim: 0.12, earthshine: 0.9, windows: 0, shine: 0 },
    ...{ flames: 0.5, glow: 0.7, plume: 1, sparks: 1, vapour: 0.8, streaks: 0.8 },
  }),
  /** Its last burn, which has all of the light. */
  launchBrake: levels({
    ...{ sun: 0, fill: 0.7, rim: 0.25, earthshine: 1.2, windows: 0, shine: 0 },
    ...{ flames: 0.3, glow: 1.2, plume: 1, sparks: 1, vapour: 0.8, streaks: 0.6 },
  }),
};
export type ShotLevels = keyof typeof launchShotSpec;
