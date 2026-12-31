import { color, num } from './spec';

/** How the launch looks and moves. launchTuning.ts takes it in. Lengths are in model units, of which a mech stands about eleven tall. */
export const launchLookSpec = {
  launchCamera: {
    /** How hard blows and speed shake the camera: 0 for not at all, as with screen shake switched off. */
    shake: num(1, 0, 3, 0.05, ''),
    /** How fast the shake shivers, against its old pace of 6 to 15 a second: fast shivers over fine detail make a flicker, which some eyes cannot bear. */
    shiverRate: num(0.3, 0.05, 1, 0.01, ''),
    /** How much of the ride's roll it keeps: a turning view sweeps the lanes past too fast. */
    rideRoll: num(0, 0, 1, 0.05, ''),
    /** How far a clamp's blow, the landing, the shot and the ride each throw it, in degrees. */
    lockKick: num(0.7, 0, 4, 0.05, '°'),
    landKick: num(1.1, 0, 4, 0.05, '°'),
    fireKick: num(3.2, 0, 10, 0.1, '°'),
    rideShake: num(0.75, 0, 4, 0.05, '°'),
    /** The trembling as the rings light, at its most, just before the shot. */
    tremble: num(0.34, 0, 3, 0.02, '°'),
    /** How long the picture is open to a moving camera, for the smear of a quick turn: 0 for no smear. */
    shutterMs: num(36, 0, 40, 1, 'ms'),
    /** The most a smear drags the picture, as a share of its height. */
    mostSmear: num(0.6, 0, 1, 0.01, ''),
    /** How much the ride pulls the picture outward from its middle. */
    rush: num(0.07, 0, 0.3, 0.005, ''),
  },
  /** The cold lights here are dark colours given strongly. A pale one would be too near the blue that marks salvage. */
  launchLight: {
    /** How much of the studio's own lights and reflections stay on, in the ship and outside it. */
    studio: num(0.04, 0, 1, 0.01, ''),
    environment: num(0.3, 0, 1, 0.01, ''),
    outside: num(0.42, 0, 1, 0.01, ''),
    /** The lamps by the sled: their colour, their light, and the glow of the lenses. */
    lampColour: color('#ffc596'),
    lamp: num(560, 0, 3000, 10, ''),
    /** The cold work light over its back, which draws its outline against the dark. */
    workColour: color('#617186'),
    work: num(2070, 0, 10000, 10, ''),
    lens: num(0.42, 0, 6, 0.02, ''),
    /** The rings: their colour, their light on the mech, on the barrel, and how bright the bars themselves are. */
    ringColour: color('#617695'),
    ringOnMech: num(2800, 0, 25000, 50, ''),
    ringOnWalls: num(1.4, 0, 12, 0.05, ''),
    ringBar: num(10.7, 0, 35, 0.1, ''),
    /** How much of the barrel's rings stay lit once the shot is away: its bars sweeping by are the worst flicker of all. */
    barAfter: num(0.2, 0, 1, 0.05, ''),
    /** How fast the barrel fades into haze with distance, and how bright that haze is beside the rings: far detail would only flicker. */
    haze: num(0.03, 0, 0.2, 0.005, ''),
    hazeLevel: num(0.25, 0, 1, 0.01, ''),
    /** How far a ring shoots past its brightness as it catches, and how long that takes to settle. */
    ringCatch: num(0.9, 0, 3, 0.05, ''),
    ringCatchMs: num(150, 20, 600, 10, 'ms'),
    /** What comes in at the far end as the outer doors part, as a share of the rings' light on the mech... */
    daylight: num(0.3, 0, 2, 0.05, ''),
    /** ...and how far its own fire lights its back as the vents blow clear, beside launchFlame.light. */
    vents: num(0.7, 0, 4, 0.05, ''),
    /** How bright the ship's windows are: rows of them whipped past the camera flicker. */
    windows: num(0, 0, 4, 0.05, ''),
    /** How strongly cold light glows, beside the hot light that always does. */
    coldGlow: num(0.34, 0, 1.5, 0.02, ''),
    /** How bright the shot and the muzzle flash, and how hard a ring flares: 0 for not at all, as with flashes switched off. */
    flash: num(1, 0, 1, 0.05, ''),
    /** The sun outside, on the mech and on the ship, and its colour. It is kept low: a hard sun on a ship's fine hull flickers as the camera whips by. */
    sunColour: color('#ffd9ac'),
    sun: num(1.8, 0, 20, 0.1, ''),
    /** What the planet sends back up at the mech, and its colour. */
    earthshineColour: color('#5c718f'),
    earthshine: num(1.5, 0, 20, 0.1, ''),
    /** A light that keeps to the camera's side, so that the mech can be read against the sun. */
    fillColour: color('#747c8b'),
    fill: num(1500, 0, 20000, 20, ''),
    /** How far the flash at the muzzle lights what is round it. */
    muzzle: num(200000, 0, 1000000, 5000, ''),
    /** The exposure of the picture, beside the game's own: in the ship, and outside. */
    exposureIn: num(1, 0.3, 3, 0.05, ''),
    exposureOut: num(1, 0.3, 3, 0.05, ''),
  },
  launchFlame: {
    /** The launch's own thrusters: the colour of the flame and of its heart, and how bright each is. */
    colour: color('#ff6d14'),
    heart: color('#ffd7a0'),
    bright: num(0.2, 0, 10, 0.05, ''),
    /** How bright the pose's wings are, as a share of the jets: wide bright feathers are the biggest thing to flicker. */
    wingBright: num(0.25, 0, 1, 0.01, ''),
    /** How much light its flames throw on the mech itself. */
    light: num(60, 0, 6000, 20, ''),
    /** How long a flame is at full thrust, beside its nozzle's width, and how far it spreads. */
    length: num(13, 1, 40, 0.5, ''),
    width: num(1.5, 0.3, 5, 0.1, ''),
    /** The wings of the pose: how far they reach, and how far out the first and the last of their feathers open, in degrees from straight down. */
    wing: num(10.5, 0, 40, 0.5, ''),
    wingFrom: num(46, 0, 180, 1, '°'),
    wingTo: num(124, 0, 180, 1, '°'),
  },
  launchWorld: {
    /** How fast the barrel goes by on the ride, in model units a second, and how bright its streaks are. */
    rideSpeed: num(330, 50, 1000, 10, 'u/s'),
    streaks: num(0.3, 0, 4, 0.05, ''),
    /** How many lanes of rush the ride's tunnel has: fewer, wider ones sweep past more calmly. */
    lanes: num(50, 10, 150, 2, ''),
    /** How bright the stars are, the lit edge of the planet, its cloud, and the sun's glow. */
    stars: num(0.9, 0, 4, 0.05, ''),
    edge: num(1, 0, 4, 0.05, ''),
    cloud: num(0.5, 0, 4, 0.05, ''),
    glare: num(1, 0, 4, 0.05, ''),
    /** How much paler than the dark the fold in the sky is. */
    fold: num(0.02, 0, 0.3, 0.002, ''),
    /** The ribbon of light it leaves outside the ship, and the ring the muzzle's blast throws out: how bright each is. */
    ribbon: num(1, 0, 3, 0.05, ''),
    blast: num(0.5, 0, 3, 0.05, ''),
    /** The vapour and the sparks. */
    vapour: num(0.5, 0, 4, 0.05, ''),
    sparks: num(0.4, 0, 4, 0.05, ''),
  },
};
