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
  /** The jets, the light its fire throws on it, the pose's wings, and the one long flame behind it. */
  | 'flames'
  | 'glow'
  | 'wings'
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
    ...{ lamp: 0.8, work: 0.7, ring: 0.73, shine: 0.35 },
    ...{ sparks: 0.8, vapour: 0.8 },
  }),
  /** There, as it stands, is clamped and is woken. */
  launchBreech: levels({
    ...{ lamp: 1, work: 0.7, ring: 0.73 },
    ...{ flames: 1, glow: 0.4, sparks: 0.8, vapour: 0.8 },
  }),
  /** As the lens is thrown at each of the six quick looks there, one a beat: the light comes up on what it finds once it is still. */
  launchLooks: levels({
    ...{ lamp: 0.1, work: 0.1, ring: 0.73 },
    ...{ flames: 1, glow: 0.4, sparks: 0.8, vapour: 0.8 },
  }),
  /** Then the doors part and the barrel's rings light one by one, up to the shot: they are flicker enough beside the lamps' halo. */
  launchRails: levels({ lamp: 0.7, work: 1, ring: 0.73, flames: 1, sparks: 0.4, vapour: 0.5 }),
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
  /** It gathers itself and opens: a shape against the sun, but for its fire. */
  launchOpening: levels({
    ...{ sun: 0.1, fill: 0.3, rim: 0, earthshine: 0.6, windows: 1, shine: 0 },
    ...{ flames: 0.4, glow: 0.45, wings: 1, sparks: 0.8, streaks: 1 },
  }),
  /** The pose, held: the light comes up on it once, and stays. */
  launchPose: levels({
    ...{ sun: 1, fill: 1, rim: 0, earthshine: 1, windows: 1, shine: 0.4 },
    ...{ flames: 1, glow: 1, wings: 1, sparks: 1, streaks: 1 },
  }),
  /** Over and down: it turns fast, so its armour goes dark again, and its trail has the light. */
  launchDive: levels({
    ...{ sun: 0.28, fill: 0.45, rim: 0, earthshine: 0.6, windows: 1, shine: 0 },
    ...{ flames: 0.1, glow: 0.35, wings: 1, plume: 1, sparks: 1, streaks: 1 },
  }),
};
export type ShotLevels = keyof typeof launchShotSpec;
