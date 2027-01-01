import { color, num } from './spec';

/**
 * The scripted scenes (plan, Phase 11): how long each kind takes, and how
 * their dust, fire and shaking look. What happens in one is in
 * src/data/scenes.json, whose times are shares of these lengths.
 */

/** One sound of a scene, as in soundTuning.ts, but it may last longer. */
const sound = (volume: number, hz: number, ms: number, drop: number, noise: number) => ({
  volume: num(volume, 0, 1, 0.01, ''),
  hz: num(hz, 20, 4000, 10, 'Hz'),
  ms: num(ms, 10, 4000, 10, 'ms'),
  drop: num(drop, 0.05, 4, 0.05, '×'),
  noise: num(noise, 0, 1, 0.05, ''),
});

export const sceneSpec = {
  scenes: {
    /** How long each kind of scene usually takes. A scene may ask for a multiple of it. */
    landingMs: num(4200, 500, 8000, 50, 'ms'),
    entranceMs: num(6800, 500, 12000, 50, 'ms'),
    endMs: num(5300, 500, 10000, 50, 'ms'),
    /** How long is left of an entrance you have seen before. */
    briefMs: num(4050, 300, 8000, 50, 'ms'),
    /** How long an entrance or an end takes no press, as your hands are still in the fight. */
    deafMs: num(500, 0, 3000, 50, 'ms'),
    /** How many of the last landings are not drawn again. There are eight, and the one a run begins with. */
    keptOut: num(5, 0, 7, 1, ''),
    /** The black bars: how much of the picture each takes. */
    bar: num(0.085, 0, 0.25, 0.005, ''),
    /** Cover is left out of a scene that takes more than this much of the picture, and is nearer than this share of the way to what is shown. */
    coverShare: num(0.04, 0, 1, 0.005, ''),
    coverNear: num(1, 0, 2, 0.05, ''),
    /** Where some could only come back in full view, the way back to the fight begins with a cut to this share of it. */
    homeCut: num(0.5, 0, 1, 0.05, ''),
    /** How long the picture takes to come up out of the dark at the start. */
    openMs: num(140, 0, 1000, 10, 'ms'),
    /** The most of the key's light a scene is seen in from near: in more, bright plates that move fast flicker. */
    dusk: num(0.52, 0.05, 1, 0.01, '×'),
    /** How much of the light a falling boss's seams give is left there, for the same reason. */
    seams: num(0.35, 0, 1, 0.05, '×'),
    /** How long the room's light takes to go, or to come back, where a scene puts it out. */
    darkMs: num(420, 0, 3000, 10, 'ms'),
    /** For how long a scene's lens is open, and the most a moving camera may drag the picture, as a share of it. Without, bright edges leap. */
    shutterMs: num(36, 0, 60, 1, 'ms'),
    mostSmear: num(0.07, 0, 0.5, 0.01, ''),
    /** How long a picture stays in the ones after it in a boss's scene: what turns, shakes or burns from near flickers less. */
    lingerMs: num(34, 0, 120, 1, 'ms'),
    /** How far the camera is on its way back when the bullets and the HUD begin to show. */
    hudBack: num(0.9, 0, 0.95, 0.05, ''),
    /** The most of a scene one frame may pass, in steps of no more than `stepMs`, so that a slow frame does not leap over a landing. */
    longestMs: num(200, 16, 250, 1, 'ms'),
    stepMs: num(40, 8, 60, 1, 'ms'),
    /** How much later than the body its arms and its head move. */
    lagMs: num(55, 0, 300, 5, 'ms'),
    /** The shake of a full blow: how far the picture moves, how long it takes to die away, how fast it swings, and how much later than the light it comes. */
    shakePx: num(5, 0, 30, 0.5, 'px'),
    shakeMs: num(560, 50, 2000, 10, 'ms'),
    shakeHz: num(4, 2, 40, 1, 'Hz'),
    shakeLagMs: num(45, 0, 300, 5, 'ms'),
  },
  sceneDust: {
    /** Its colour in full light. The sector's light does the rest. */
    color: color('#928d84'),
    /** How much light it returns of the sector's key, of the lamp, and of a fire near it. */
    keyLight: num(0.8, 0, 3, 0.02, ''),
    /** The light there is even in the darkest sector, and how much of the key's colour it takes. */
    least: num(0.3, 0, 2, 0.02, ''),
    tint: num(0.35, 0, 1, 0.05, ''),
    lampLight: num(0.16, 0, 3, 0.02, ''),
    fireLight: num(0.5, 0, 5, 0.05, ''),
    /** How dark its underside is, as a share of its top. */
    shade: num(0.42, 0, 1, 0.02, ''),
    thick: num(1.1, 0, 2, 0.05, '×'),
    lifeMs: num(2200, 200, 8000, 50, 'ms'),
    /** How much faster it clears once the fight is on. */
    hurry: num(2.5, 1, 20, 0.5, '×'),
  },
  /** What a landing breaks and throws about. Lengths are in model units, times in ms. */
  sceneFloor: {
    /** How much brighter than the floor the broken edges of its plates are, and a plate that has tipped toward the light. */
    edge: num(1.7, 0, 12, 0.1, '×'),
    tipped: num(1.3, 0, 8, 0.1, '×'),
    /** How fast the break runs outward, a second, and how long a plate takes to come down again. */
    runs: num(150, 10, 600, 5, ''),
    hopMs: num(300, 50, 1500, 10, 'ms'),
    /** How high a crate or a scrap by the blow jumps, and how long the shock takes to go out so far as it goes. */
    jump: num(1.5, 0, 8, 0.1, ''),
    jumpMs: num(360, 50, 1500, 10, 'ms'),
  },
  /** The night over the walls, in the colours of the fall's own haze: how bright it is, and its lamps. */
  sceneNight: {
    light: num(1, 0, 6, 0.05, '×'),
    lamps: num(1, 0, 10, 0.1, '×'),
  },
  sceneFire: {
    /** The flames under a mech that comes down on its jets, in model units, at full power. */
    length: num(9, 0, 40, 0.5, ''),
    width: num(2.2, 0, 10, 0.1, ''),
    /** What the light of a fire or a blow does: to the mechs, to the floor, and how far it goes. */
    light: num(26, 0, 120, 1, ''),
    floor: num(2.4, 0, 12, 0.1, '×'),
    reach: num(150, 20, 600, 5, 'px'),
  },
  /** The lines of light the Loom hangs in. Widths are in model units. */
  sceneLines: {
    color: color('#dcb593'),
    /** How wide a line is, and the glow round it. */
    width: num(0.11, 0, 2, 0.01, ''),
    glow: num(1.1, 0, 10, 0.1, ''),
    /** The light it throws on the floor by the wall it is strung to. */
    reach: num(70, 0, 400, 5, 'px'),
    /** How long one takes to shoot across, and once it is let go, to fall, and to go out. */
    growMs: num(190, 0, 3000, 10, 'ms'),
    dropMs: num(420, 10, 3000, 10, 'ms'),
    dieMs: num(900, 10, 5000, 10, 'ms'),
  },
  /** The sounds of the scenes: see src/game/sceneSounds.ts. The first is something heavy coming down through the air. */
  sceneFall: sound(0.3, 460, 700, 0.3, 0.75),
  /** Rockets close to, in pieces that run into one another. */
  sceneJets: sound(0.34, 90, 900, 0.8, 0.95),
  /** Five blows: feet on a floor, a floor that breaks, metal along it, metal on metal, and a hull that rolls. */
  sceneThud: sound(0.75, 60, 700, 0.35, 0.55),
  sceneCrunch: sound(0.6, 110, 620, 0.3, 0.85),
  sceneScrape: sound(0.3, 640, 900, 0.45, 0.9),
  sceneClang: sound(0.5, 230, 820, 0.7, 0.35),
  sceneGrind: sound(0.42, 150, 640, 0.5, 0.8),
  /** A pod's bolts, all at once. */
  sceneBolts: sound(0.55, 880, 260, 0.2, 0.7),
  /** Pieces of a roof coming down. */
  sceneRubble: sound(0.4, 90, 520, 0.4, 0.95),
  /** A mech straightening up. */
  sceneServo: sound(0.12, 170, 640, 1.7, 0.3),
  /** What is felt in a floor before anything is seen: low, and rising. */
  sceneHum: sound(0.3, 40, 1500, 2.2, 0.35),
  /** Broken floor that gives a little more. */
  sceneSettle: sound(0.2, 130, 260, 0.45, 0.9),
  /** One of its own for each boss. A gate's hinges, which take the weight. */
  sceneGate: sound(0.5, 50, 1500, 1.5, 0.45),
  /** A hauler's engine. */
  sceneEngine: sound(0.5, 40, 1300, 1.25, 0.6),
  /** A wire drawn tight. */
  sceneWires: sound(0.26, 610, 1100, 0.95, 0),
  /** Something very heavy that turns in the floor. */
  sceneTurning: sound(0.5, 70, 1700, 0.8, 0.5),
  /** A mech like yours, coming on. */
  sceneWaking: sound(0.32, 80, 1500, 2.4, 0.1),
  /** A long blade out of its sheath. */
  sceneBlades: sound(0.3, 1500, 620, 0.55, 0.45),
};
