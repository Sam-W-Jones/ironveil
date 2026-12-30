import { color, num } from './spec';

/**
 * How a mech on thrusters hangs, leans and burns, and what that does to the
 * floor under it. All of it is for show: the simulation moves a circle, and
 * the hitbox stays where that is.
 */
export const flightSpec = {
  flight: {
    /** How far the hips rise over where they stand. The rest of the way up is legs drawn in, so the hitbox stays at the waist. */
    risePx: num(9, 0, 20, 0.5, 'px'),
    /** How far it tips into its movement at full speed, and into a dash. */
    leanDeg: num(15, 0, 40, 1, '°'),
    dashLeanDeg: num(27, 0, 60, 1, '°'),
    /** How late it is in that: about how long it takes to get there. It goes a little past, then settles. */
    leanMs: num(190, 20, 1000, 10, 'ms'),
    /** How far its legs trail behind it at full speed, and how late they are. */
    trailDeg: num(46, 0, 90, 1, '°'),
    trailMs: num(300, 20, 1500, 10, 'ms'),
    /** How much each overshoots: 1 never does, and near 0 swings on and on. */
    settle: num(0.52, 0.1, 1.5, 0.02, ''),
    /** How quickly the legs turn to a new direction: the time to cover about two thirds of the way. */
    turnMs: num(130, 0, 600, 10, 'ms'),
    /** At rest: how far it rises and sinks, how far it drifts to the sides, and how long one rise takes. */
    bobPx: num(1.6, 0, 8, 0.1, 'px'),
    driftPx: num(1.5, 0, 8, 0.1, 'px'),
    bobMs: num(3300, 500, 10000, 100, 'ms'),
    /** How quickly it lifts off the floor, as when the refit bay closes. */
    liftMs: num(260, 0, 2000, 20, 'ms'),
  },
  /** The thrusters in its legs: their flames, and the light those throw on the floor. Quieter than any bullet. */
  jets: {
    /** How long a flame is when a thruster pushes with all it has, and in a dash. At rest it is `rest` of the first. */
    flamePx: num(24, 0, 80, 1, 'px'),
    dashPx: num(44, 0, 160, 1, 'px'),
    rest: num(0.46, 0, 1, 0.02, ''),
    /** How bright a flame is. */
    glow: num(1.25, 0, 5, 0.05, ''),
    /** How quickly one grows, and how quickly it dies away. */
    growMs: num(35, 0, 400, 5, 'ms'),
    fadeMs: num(110, 0, 800, 10, 'ms'),
    /** The light under each foot: how far it reaches, and how many times it brightens the floor. */
    poolPx: num(25, 0, 120, 1, 'px'),
    poolLight: num(1.7, 0, 12, 0.1, '×'),
    /** What that light makes of a floor. Paler than the flame, or a blue floor would look rusty. */
    castColor: color('#ffb070'),
    /** Legs that burn nothing: what rises from the floor to them, and how long one thread is. It must never look lit. */
    threadColor: color('#77727e'),
    threadPx: num(17, 0, 60, 1, 'px'),
  },
  /** The dust thrusters drive out along the floor. */
  downwash: {
    /** Its colour, plain so that it is never taken for a light, and how much of the floor a puff hides. */
    color: color('#78756f'),
    alpha: num(0.34, 0, 1, 0.01, ''),
    /** How many puffs a second one foot drives out at full push. */
    rate: num(34, 0, 120, 1, '/s'),
    /** How far one runs, how large it grows, and how long it lasts. */
    reachPx: num(40, 0, 160, 2, 'px'),
    sizePx: num(16, 1, 60, 1, 'px'),
    lifeMs: num(620, 50, 3000, 10, 'ms'),
  },
};
