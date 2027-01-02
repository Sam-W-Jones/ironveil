import { color, num } from './spec';

/**
 * How the stage shows what is coming, and who is what (plan, Phase 4). How
 * long each warning lasts is the attack's own `windupMs`, in enemies.json.
 */
export const telegraphSpec = {
  telegraph: {
    /** What an enemy is about to do: the line of a shot, the lane of a charge, the circle of a stamp or a shell. */
    color: color('#ffb938'),
    /** How strong a warning is in the moment before it comes. It starts at a third of this. */
    alpha: num(0.75, 0.05, 1, 0.05, ''),
    /** How strongly the inside of a lane or a circle is filled, next to its edge. */
    fill: num(0.14, 0, 1, 0.01, ''),
    edgeWidth: num(2, 0.5, 6, 0.5, 'px'),
    /** The arrows that say streams are about to turn back reach this far out... */
    turnSignReach: num(250, 80, 600, 10, 'px'),
    /** ...and as far round as the streams get this long after they have turned. */
    turnSignMs: num(900, 100, 3000, 50, 'ms'),
    /** The size of the lights that run between a pair about to change places. */
    swapDot: num(9, 2, 30, 1, 'px'),
    /** The size of the dots in a lane where bullets will be left lying. */
    trailDot: num(4, 1, 12, 0.5, 'px'),
    /** The light round what a Warden shields, the reach of its shield, and the line between the two. */
    shieldColor: color('#46d39a'),
    /** An elite's sign, at its feet: its shape and how it moves tell the trait (elites.json names it), never its colour. */
    eliteColor: color('#ff6200'),
    /** How far out the sign lies, as a multiple of the enemy's radius, and how thick its lines are. */
    eliteReach: num(1.9, 1, 4, 0.05, '×'),
    eliteWidth: num(3, 0.5, 10, 0.5, 'px'),
    /** How often a crackling ring jumps to a new shape. */
    crackleMs: num(90, 20, 500, 10, 'ms'),
    /** How long the streaks behind a swift one are, and how much longer at its full speed. */
    streakPx: num(34, 0, 120, 2, 'px'),
    streakRunPx: num(26, 0, 120, 2, 'px'),
    /** How often the broken ring beats while its enemy is whole, and as it is about to die. */
    beatSlow: num(0.9, 0.1, 3, 0.1, '/s'),
    beatFast: num(3, 0.1, 6, 0.1, '/s'),
    /** How strongly an elite's panels are lit. */
    eliteLight: num(0.6, 0, 1, 0.05, ''),
    /** How high a lobbed shell rises over the bullets, halfway there. */
    shellRise: num(130, 0, 400, 5, 'px'),
    /** How far a gun kicks back into its enemy when it fires, in the model's units. */
    kick: num(0.5, 0, 2, 0.05, ''),
  },
  /** What your own parts do round the mech: blades, shields and Q's abilities. How far each reaches is in parts.json. */
  gear: {
    /** A blade's light stays this long after it has stopped cutting. */
    sweepFadeMs: num(110, 0, 500, 10, 'ms'),
    shieldWidth: num(3, 0.5, 10, 0.5, 'px'),
    /** How long a shield stays bright after it stops a bullet. */
    blockMs: num(140, 0, 500, 10, 'ms'),
    /** The aegis is drawn this far round the mech. It guards the whole mech, whatever this says. */
    aegisRadius: num(30, 10, 80, 1, 'px'),
    /** How long the ring of an aegis that broke takes to fade. */
    breakMs: num(260, 0, 1000, 10, 'ms'),
    /** How long a vent's ring takes to reach its edge. */
    ventMs: num(320, 50, 1000, 10, 'ms'),
    /** How long the ring of a dash that ends in a blow takes to fade. Its size is what the dash reaches. */
    landMs: num(300, 50, 1000, 10, 'ms'),
    /** The ring round the mech when a core does something small: a core cooled right down, a dash given back, a pip mended. */
    markRadius: num(50, 10, 120, 1, 'px'),
    /** How much wider than a bullet of yours its halo is, when it hits as hard as your core can make it. */
    hardHalo: num(3, 0, 8, 0.25, '×'),
    /** How far the heat a dash throws off is seen to go, and how tall it burns out of a core held at its limit. */
    plumeReach: num(95, 10, 250, 5, 'px'),
    limitFlame: num(44, 0, 120, 2, 'px'),
    /** How high legs that jump over cover have the mech, halfway there. */
    leapRise: num(80, 0, 200, 5, 'px'),
    /** The tallest the flames of floor a dash has left burning are, and how long it or a decoy takes to fade at its end. */
    fireHeight: num(48, 0, 120, 1, 'px'),
    fireFadeMs: num(350, 0, 2000, 10, 'ms'),
    /** How big a drone that is not on the mech's shoulder is drawn, against the usual size of a model, and how high it hovers. */
    droneScale: num(0.55, 0.2, 1.5, 0.05, '×'),
    droneHeight: num(26, 10, 120, 1, 'px'),
    /** How long the light of barrels grinding, or a shield that rammed, stays bright after each stop or blow. */
    grindMs: num(160, 0, 500, 10, 'ms'),
    /** How wide a mark on an enemy a painting gun has marked is, past the enemy's own edge. */
    markPad: num(9, 0, 30, 1, 'px'),
    /** How long the streaks of a lunge's light take to fade, and how long they are. */
    streakMs: num(260, 0, 1000, 10, 'ms'),
    streakLength: num(110, 0, 200, 5, 'px'),
    /** How long the light is behind each shot of a beam that bounces or burns, a slug, and a bullet you sent back. */
    beamTail: num(90, 0, 300, 5, 'px'),
    slugTail: num(150, 0, 400, 5, 'px'),
    turnedTail: num(42, 0, 200, 2, 'px'),
    /** How far a gun that throws you back is seen to blow out ahead of it. */
    kickReach: num(85, 0, 250, 5, 'px'),
    /** How long the rings that close on you take, when a dash makes an arm ready. */
    fillMs: num(280, 0, 1000, 10, 'ms'),
    /** How tall the flames on a burning enemy get, past its own size, and how long it takes to cool. */
    burnFlame: num(30, 0, 120, 1, 'px'),
    burnFadeMs: num(260, 0, 2000, 10, 'ms'),
    /** The HUD's bar for the vent, once it is ready. The pulse's is pulse.color, and the aegis's your bullets' colour. */
    ventColor: color('#ff8a3c'),
  },
};
