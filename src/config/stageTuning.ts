import { color, num } from './spec';

/**
 * The 3D stage's tuning (plan, Phase 2b): the camera's tilt, how large the
 * mechs stand, the light and the room's colours. tuning.ts takes these in,
 * so they show in the debug panel with the rest. Nothing here changes the
 * simulation.
 */
export const stageSpec = {
  stage: {
    /** How far the camera leans from straight down. More shows more of the mechs' fronts, and hides more floor behind them. */
    tiltDeg: num(42, 10, 65, 1, '°'),
    /** The height of the bullets' plane over the floor: about a mech's chest. Cover rises to it. */
    planeHeight: num(38, 10, 80, 1, 'px'),
    /** Pixels for one unit of a model. The reference's middle frame is about eleven units tall. */
    modelScale: num(6, 3, 10, 0.1, 'px'),
    /** The brightness of the whole picture. */
    exposure: num(1.05, 0.3, 3, 0.05, ''),
    /** The main light, which casts the shadows. */
    keyLight: num(5, 0, 8, 0.1, ''),
    /** The two lights behind, which edge everything. */
    rimLight: num(5, 0, 8, 0.1, ''),
    /** What metal reflects. */
    reflections: num(1.5, 0, 3, 0.05, ''),
    /** How strongly hot orange light glows. Low quality has none. */
    bloom: num(0.34, 0, 1.5, 0.02, ''),
    /** How much of each frame goes on building shapes ahead of their use, when the game starts. */
    buildMs: num(3, 0, 20, 0.5, 'ms'),
  },
  /** How the mechs carry themselves. All of it is for show: the simulation moves a circle. */
  walk: {
    /** How many full strides a second the legs take at most. A faster mech takes longer ones. */
    cadence: num(2.6, 0.5, 6, 0.1, '/s'),
    /** How quickly the legs turn to a new direction: the time to cover about two thirds of the way. */
    turnMs: num(70, 0, 400, 5, 'ms'),
    /** How far the mech tips into its movement at full speed. */
    leanDeg: num(9, 0, 40, 1, '°'),
    /** How far it tips into a dash. */
    dashLeanDeg: num(24, 0, 60, 1, '°'),
    /** How quickly it tips. */
    leanMs: num(80, 0, 500, 5, 'ms'),
    /** How high hovering legs float. */
    hover: num(4, 0.5, 20, 0.5, 'px'),
    /** How far a shot throws the arm back, and how quickly it settles. */
    kick: num(0.7, 0, 4, 0.1, ''),
    kickMs: num(90, 10, 500, 5, 'ms'),
    /** How quickly an enemy's body turns to where it faces. */
    enemyTurnMs: num(80, 0, 500, 5, 'ms'),
  },
  /** The light a fight throws off. */
  sparks: {
    /** The glow of thrusters, muzzles and burning edges. The look's one accent, and never a bullet's colour. */
    hotColor: color('#ff9030'),
    /** The heart of a flash. */
    flashColor: color('#ffd9a8'),
    /** How many sparks a hit on an enemy, a hit on you, and a death throw. 0 shows none. */
    hit: num(4, 0, 40, 1, ''),
    hurt: num(26, 0, 100, 1, ''),
    death: num(34, 0, 150, 1, ''),
    speed: num(260, 20, 900, 10, 'px/s'),
    lifeMs: num(480, 50, 2000, 10, 'ms'),
    size: num(2.4, 0.5, 8, 0.1, 'px'),
    /** How sparks fall, how much of its speed one keeps each second, and how much of its fall in a bounce. */
    gravity: num(520, 0, 2000, 20, 'px/s²'),
    drag: num(0.12, 0.01, 1, 0.01, ''),
    bounce: num(0.35, 0, 0.9, 0.05, ''),
    /** A spark is drawn as a streak, as long as it flies in this time. */
    streakMs: num(35, 0, 200, 5, 'ms'),
    /** How large and how long a muzzle's flash is. */
    muzzlePx: num(26, 0, 80, 1, 'px'),
    muzzleMs: num(60, 10, 300, 5, 'ms'),
    /** How long a thruster's flame is in a dash. */
    flamePx: num(46, 0, 160, 2, 'px'),
  },
  /** What a hit of yours does to the look of what it lands on (plan, Phase 7). How long a flash lasts is husk.hitFlashMs. */
  hits: {
    /** How strongly a hit lights an enemy's edges and the plates that face the shot... */
    flash: num(0.8, 0, 1, 0.05, ''),
    /** ...and a boss's, which is far larger and hit far more often. */
    bossFlash: num(0.45, 0, 1, 0.05, ''),
    /** An enemy does not flash again sooner than this, so steady fire cannot keep it lit. Three flashes a second is the most that is safe for every eye. */
    gapMs: num(340, 0, 1000, 10, 'ms'),
    /** The glow where a shot lands, which every hit has: how far it reaches, and how long it lasts. */
    glowPx: num(9, 0, 40, 1, 'px'),
    glowMs: num(80, 10, 400, 10, 'ms'),
  },
  /** A boss coming apart (plan, Phase 7). How long it takes is run.bossFallMs, and all of this fits in it. */
  fall: {
    /** About how many pieces it breaks into, and how many bursts break it, the last one included. */
    pieces: num(34, 4, 60, 1, ''),
    bursts: num(9, 1, 16, 1, ''),
    /** How far through its fall the last burst comes. */
    lastAt: num(0.74, 0.3, 1, 0.02, ''),
    /** How far its pieces are flung, as a multiple of its radius, and how hard they fall. */
    reach: num(1.5, 0, 4, 0.1, '×'),
    gravity: num(900, 200, 3000, 50, 'px/s²'),
    /** How much the bursts light up: 0 leaves a soft glow that comes and goes, as with the flashes off. */
    flash: num(1, 0, 1, 0.05, ''),
    /** How large a burst is, and the last, as multiples of its radius. */
    burstSize: num(0.9, 0, 4, 0.1, '×'),
    lastSize: num(2.4, 0, 6, 0.1, '×'),
    /** The light that breaks out of its seams, and how many times as bright. */
    seamColor: color('#ff6a2a'),
    seamLight: num(1.2, 0, 4, 0.1, '×'),
    /** How dark its wreck goes. */
    dark: num(0.75, 0, 1, 0.05, ''),
    /** How high the wreck stands off the floor at most: the rest of it sinks in. */
    tallPx: num(13, 2, 60, 1, 'px'),
  },
  /** Doors and the rest of what stands in a run's rooms. */
  fixtures: {
    /** The light in an open doorway, as if from a lamp in the next room. */
    openColor: color('#cdb88a'),
    openLight: num(1.1, 0, 4, 0.1, ''),
    /** How quickly doors rise and sink: the time to cover about two thirds of the way. */
    doorMs: num(90, 0, 600, 10, 'ms'),
    /** How much of a sector's own colour its floor takes. */
    sectorTint: num(0.6, 0, 1, 0.05, ''),
  },
  /** The floor and walls. All darker than any mech, so the bullets and mechs stand out. */
  floor: {
    baseColor: color('#101013'),
    /** The floor under the light. It fades to baseColor away from it. */
    litColor: color('#28282c'),
    /** How far the light reaches from the middle of the room. */
    lightRadius: num(560, 100, 2000, 20, 'px'),
    /** The seams between floor plates, so movement is visible against the floor. */
    seamColor: color('#08080a'),
    plateSize: num(128, 32, 320, 8, 'px'),
    /** How strong the seams are. 0 hides them. */
    seamStrength: num(0.7, 0, 1, 0.05, ''),
    /** How worn the floor looks. */
    grain: num(0.3, 0, 1, 0.05, ''),
  },
};
