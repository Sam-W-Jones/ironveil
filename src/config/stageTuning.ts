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
    /** How far a shot throws the arm back, and how quickly it settles. */
    kick: num(0.7, 0, 4, 0.1, ''),
    kickMs: num(90, 10, 500, 5, 'ms'),
    /** How quickly an enemy's body turns to where it faces. */
    enemyTurnMs: num(80, 0, 500, 5, 'ms'),
    /** How quickly a boss's arms fold out or away, as it changes what it does with them. */
    armMs: num(150, 0, 1000, 10, 'ms'),
    /** How bright the lamps are on the arms it has in use. A warning lights them fully. */
    armLamp: num(0.4, 0, 1, 0.05, ''),
    /** A boss's front plate as it falls off (plan, Phase 10): how long it takes to reach the floor, and how far out it lands beside where it hung. */
    plateFallMs: num(450, 50, 2000, 10, 'ms'),
    plateReach: num(2, 1, 4, 0.1, '×'),
    /** How long it lies there, going dark, and how long it then takes to burn away. It stops nothing. */
    plateLieMs: num(1200, 0, 10000, 100, 'ms'),
    plateBurnMs: num(700, 50, 4000, 50, 'ms'),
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
    /** A locked door in a fight is a thin strip of light. Far from it, the strip is this bright... */
    lockedLight: num(0.2, 0, 1, 0.02, ''),
    /** ...and this bright once you are within lockedNearPx of it. It eases between the two. */
    lockedNearLight: num(0.76, 0, 1, 0.02, ''),
    lockedNearPx: num(60, 0, 400, 5, 'px'),
    lockedFarPx: num(320, 20, 1200, 10, 'px'),
    /** The soft glow it throws on the floor in front: its radius, and how strong it is far away and near. */
    lockedGlowPx: num(80, 0, 300, 5, 'px'),
    lockedGlow: num(0.12, 0, 1, 0.02, ''),
    lockedNearGlow: num(0.56, 0, 2, 0.02, ''),
    /** How quickly doors rise and sink: the time to cover about two thirds of the way. */
    doorMs: num(90, 0, 600, 10, 'ms'),
    /** Shut, a door has two bars from its posts, and a lamp between them. How the lamp looks: its colour, its size, and how bright it is far off and near... */
    lampColor: color('#6073bf'),
    lampPx: num(4.6, 0, 12, 0.2, 'px'),
    lampLight: num(0.44, 0, 2, 0.02, ''),
    lampNearLight: num(0.7, 0, 2, 0.02, ''),
    /** ...and how the bars slam: the time between one door's and the next, and how much they bounce, from 0.1 (a lot) to 1 (not at all). */
    slamGapMs: num(40, 0, 200, 5, 'ms'),
    barDamping: num(0.62, 0.1, 1, 0.02, ''),
    /** What they throw where they meet: dust, and sparks of a cold colour (never the warm one of your thrusters). */
    slamDust: num(14, 0, 40, 1, ''),
    slamSparks: num(10, 0, 40, 1, ''),
    slamSparkColor: color('#6073bf'),
    /** How hard the first slam shakes the view, as a share of the screen shake setting, and for how long. */
    slamShake: num(0.8, 0, 3, 0.05, ''),
    slamShakeMs: num(260, 0, 1000, 10, 'ms'),
    /** A push at a locked door: the bars rattle by this far, and the lamp and strip flare by this much, for this long. */
    knockPx: num(1.6, 0, 8, 0.1, 'px'),
    knockFlare: num(0.7, 0, 2, 0.05, ''),
    knockMs: num(320, 50, 1500, 10, 'ms'),
    /** How long the bars take to draw back when the fight is won, before the door sinks. */
    barBackMs: num(220, 0, 1000, 10, 'ms'),
    /** How much of a sector's own colour its floor takes. */
    sectorTint: num(0.6, 0, 1, 0.05, ''),
  },
  /** Your mech's small warm lights, which read from above. The look's one accent, so none is white: white is the hitbox's. */
  mechLights: {
    /** The glow at each thruster: its radius at rest, walking at full speed, and in a dash. */
    thrusterRestPx: num(3.5, 0, 20, 0.5, 'px'),
    thrusterWalkPx: num(7.5, 0, 30, 0.5, 'px'),
    thrusterDashPx: num(15, 0, 50, 0.5, 'px'),
    /** How bright the thrusters are, and how quickly they grow or fade. */
    thrusterGlow: num(0.9, 0, 2, 0.05, ''),
    thrusterMs: num(90, 10, 600, 10, 'ms'),
    /** The glow at a muzzle: its radius at full heat, how bright, and its brightness at a first shot's worth of heat. */
    muzzlePx: num(8, 0, 30, 0.5, 'px'),
    muzzleGlow: num(1, 0, 2, 0.05, ''),
    muzzleLeast: num(0.12, 0, 1, 0.02, ''),
    /** Its colour while an overheat locks the arms, and how bright it is then. A dull red, and steady. */
    overheatColor: color('#a8261a'),
    overheatGlow: num(0.55, 0, 2, 0.05, ''),
    /** The light the thrusters throw on the floor under them, in a dash. */
    thrusterPoolPx: num(34, 0, 120, 2, 'px'),
  },
  /**
   * How your mech comes apart when it goes down. Everything counts the
   * simulation's steps from the moment it goes down, so it holds still with
   * the game. It burns away over mech.fallMs, ending as the run does.
   */
  breakup: {
    /** How hard its parts are thrown: along the floor, and up. */
    flingSpeed: num(120, 0, 500, 10, 'px/s'),
    flingLift: num(230, 0, 800, 10, 'px/s'),
    /** How fast they spin, at most, in turns a second. */
    spin: num(1.6, 0, 6, 0.1, '/s'),
    /** The share of a part's speed a bounce keeps. */
    bounce: num(0.3, 0, 0.8, 0.05, ''),
    /** How many bursts go off in it, and the share of the time they are spread over. */
    bursts: num(6, 0, 20, 1, ''),
    burstSpread: num(0.65, 0.1, 1, 0.05, ''),
    /** Sparks in each burst, and the size of the flash that opens it. */
    burstSparks: num(16, 0, 80, 1, ''),
    burstFlashPx: num(22, 0, 80, 1, 'px'),
    /** The share of the time by which its lights are out. */
    lightsOut: num(0.55, 0.05, 1, 0.05, ''),
  },
  /** The floor and walls. All darker than any mech, so the bullets and mechs stand out. */
  floor: {
    baseColor: color('#0d0d10'),
    /** The floor under the light. It fades to baseColor away from it. */
    litColor: color('#2c2c30'),
    /** How far the light reaches from the middle of the room. */
    lightRadius: num(560, 100, 2000, 20, 'px'),
    /** The seams, cracks and slots in it, so that movement shows against it, and how strong they are: 0 hides them. */
    seamColor: color('#08080a'),
    seamStrength: num(0.6, 0, 1, 0.05, ''),
    /** About how wide the pieces of a steel deck are. Poured slabs and cracked stone come in larger ones. */
    plateSize: num(128, 32, 320, 8, 'px'),
    /** How worn it looks: stains, clouds and brushing. */
    grain: num(0.3, 0, 1, 0.05, ''),
    /** How strongly what lies in it shows: painted lanes and a drain, rails and oil, or cables. */
    marks: num(0.4, 0, 1, 0.05, ''),
    /** How much light the edges of seams catch. */
    edgeLight: num(0.6, 0, 2, 0.05, ''),
    /** How much of the light over the room the floor mirrors, as a share of litColor. */
    sheen: num(0.35, 0, 2, 0.05, ''),
    /** The strip of glass along the halls' walls: dimmer than an open door, so that it is never taken for one. */
    galleryColor: color('#b9b4a6'),
    galleryLight: num(0.1, 0, 1, 0.01, ''),
  },
  /**
   * What cover is made of in each sector: see coverSkin.ts. The colours are
   * the paint's and the metal's own, and the two shares of light below bring
   * them to what the room needs: under a mech, and far under a bullet.
   */
  cover: {
    /** How much of the light on them the tops return, which lie flat under it, and the fronts, which it only grazes. */
    lidLight: num(0.36, 0.05, 1.5, 0.01, ''),
    sideLight: num(1.5, 0.1, 6, 0.1, ''),
    /** How many times as much in the two darker sectors, whose light would otherwise leave cover darker than the floor. */
    hallsLight: num(1.7, 0.2, 5, 0.05, '×'),
    deepLight: num(2.3, 0.2, 5, 0.05, '×'),
    /** The brightest that any of it gets, as light: an edge of bare steel under a lamp stays under this. A mech's reach 1. */
    glint: num(0.2, 0.02, 2, 0.02),
    /** How much paint has come off: 0 leaves only its edges bare. */
    wear: num(0.5, 0, 1, 0.05, ''),
    /** The dull metal under the paint. */
    bareColor: color('#55534f'),
    /** Recesses, bare steel, straps and stencils, everywhere. */
    darkColor: color('#19191b'),
    steelColor: color('#5a5b5f'),
    strapColor: color('#26241f'),
    stencilColor: color('#8a897f'),
    /** Upper Yards: freight. */
    yardsMetal: color('#54575d'),
    yardsSlate: color('#435869'),
    yardsOxide: color('#6b4d3b'),
    yardsSand: color('#6e6850'),
    /** Middle Halls: machines. */
    hallsMetal: color('#47474a'),
    hallsGreen: color('#445648'),
    hallsBrown: color('#5c4a3b'),
    hallsGrey: color('#66656a'),
    /** Deep Floor: rock, rock newly cut, and dead consoles. */
    deepStone: color('#4d4c52'),
    deepCut: color('#66646a'),
    deepShell: color('#55564f'),
    deepGlass: color('#0b0d10'),
  },
  /** How the crates that shots break look: see crateActors.ts. How much one takes is crates.health. */
  crateLook: {
    /** Their thin boards, paler than any cover so that you can tell what gives way, the frame under them and their straps. */
    boardColor: color('#8b877b'),
    frameColor: color('#4c4b49'),
    strapColor: color('#2a2825'),
    /** How many times as much light their tops and their fronts return as cover's do. */
    light: num(1.05, 0.1, 5, 0.05, '×'),
    sideLight: num(0.55, 0.1, 5, 0.05, '×'),
    /** How far one shakes when a shot hits it, and for how long. 0 for no shake. */
    shakePx: num(2.5, 0, 12, 0.5, 'px'),
    shakeMs: num(160, 0, 1000, 10, 'ms'),
    /** How far its pieces fly at most when it breaks, how far they are thrown up, and how fast they fall. */
    throwPx: num(44, 0, 200, 2, 'px'),
    liftPx: num(16, 0, 100, 1, 'px'),
    gravity: num(900, 100, 4000, 50, 'px/s²'),
    /** How much darker they get as they come to rest, so that they are not taken for salvage. */
    litterDark: num(0.55, 0, 1, 0.05),
    /** The shade on the floor round its foot: how dark, and how far it reaches. */
    shade: num(0.58, 0, 1, 0.02),
    shadePx: num(30, 1, 100, 1, 'px'),
    /** The dust as it breaks, plain grey, as any warmth in it would look like a light: how long it hangs, the size of a puff, and how much of it shows. */
    dustColor: color('#6a6a6c'),
    dustMs: num(500, 0, 3000, 20, 'ms'),
    dustPx: num(26, 0, 60, 1, 'px'),
    dustAlpha: num(0.4, 0, 1, 0.02),
  },
};
