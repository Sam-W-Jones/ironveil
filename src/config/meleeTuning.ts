import { num } from './spec';

/**
 * The tuning of close fighting that no one part owns: guard, stagger, and how
 * the melee arms move things about. tuning.ts takes these in. Each arm's own
 * numbers are in src/data/parts.json.
 */
export const meleeSpec = {
  /** The armour that melee arms give, over your pips: see guard.ts. */
  guard: {
    /** The most segments each melee arm can hold. */
    perArm: num(2, 0, 6, 1, ''),
    /** And the most of them all, however many arms there are. */
    most: num(4, 0, 12, 1, ''),
    /** How many hits make a segment. */
    hits: num(4, 1, 12, 0.5, ''),
    /** How long a saw has to bite to make one. */
    sawMs: num(2000, 200, 6000, 100, 'ms'),
    /** With nothing hit for this long, it begins to go... */
    idleMs: num(3000, 0, 15000, 250, 'ms'),
    /** ...one segment in this long. */
    drainMs: num(1000, 100, 10000, 100, 'ms'),
    /** How long nothing can hit you after one breaks. */
    graceMs: num(100, 0, 2000, 50, 'ms'),
  },
  /** What a melee hit does to a small enemy: see stagger.ts. */
  stagger: {
    ms: num(550, 0, 3000, 50, 'ms'),
  },
  /** How the melee arms move you and what they catch. */
  melee: {
    /** How far from an enemy you stop when something takes you to it, your body's edge from its edge. */
    gap: num(5, 0, 40, 1, 'px'),
    /** What takes you or an enemy along lets go after this long, wherever it is. */
    haulMs: num(1500, 200, 5000, 100, 'ms'),
    /** A weight on a chain begins to swing at this share of its full speed... */
    ballStartShare: num(0.6, 0.05, 1, 0.05, ''),
    /** ...from this far to its own side of your aim, and across it. */
    ballStartDeg: num(50, 0, 180, 5, '°'),
    /** A press alone swings it this much of a turn, and then it comes in, which takes this long. */
    ballLeastTurn: num(0.6, 0, 2, 0.05, 'turns'),
    ballInMs: num(200, 20, 1000, 10, 'ms'),
    /** Back from where it flew to, it swings at least this much of a turn before it flies again. */
    ballAgainTurn: num(0.75, 0.1, 3, 0.05, 'turns'),
    /** How fast a saw draws you up to what it is in. */
    sawPull: num(90, 0, 400, 5, 'px/s'),
    /** Out of anything, a saw loses its bite this many times as fast as it won it. */
    sawFade: num(3, 0.25, 20, 0.25, '×'),
    /** How far what a hook has struck is knocked away again. */
    hookParting: num(26, 0, 200, 2, 'px'),
    /** How fast an enemy held on a line can be swung round you. */
    tetherSwing: num(900, 100, 3000, 50, 'px/s'),
    /** What a bullet that meets it does to it, for each pip it would have taken from you. */
    tetherHurt: num(1, 0, 10, 0.5, ''),
    /** How far round your aim a rush looks for an enemy, to either side. */
    rushDeg: num(50, 5, 180, 5, '°'),
  },
  /** The plates of light a guard is drawn as, and its segments on the HUD. */
  guardLook: {
    /** How far from the mech's middle they stand, how much of the way round it each covers, and its foot's and top's height. */
    radius: num(29, 12, 60, 1, 'px'),
    wideDeg: num(66, 10, 90, 2, '°'),
    foot: num(16, 0, 60, 1, 'px'),
    top: num(50, 10, 100, 1, 'px'),
    turnDeg: num(38, 0, 360, 2, '°/s'),
    /** How long a new one takes to close in, and a broken one to fly off. */
    closeMs: num(260, 20, 1000, 10, 'ms'),
    breakMs: num(380, 20, 1500, 10, 'ms'),
  },
  /** What the melee arms and the rush leave in the air. How far each reaches is the arm's own. */
  meleeLook: {
    /** How long the ring of a blow takes to fade. */
    ringMs: num(420, 50, 1000, 10, 'ms'),
    /** How far round behind it a swinging weight's trail reaches, at its fastest. */
    trailDeg: num(80, 0, 180, 5, '°'),
    /** How many sparks a blow throws, and a saw in a second while it bites. */
    sparks: num(20, 0, 80, 1, ''),
    sawSparks: num(70, 0, 200, 5, '/s'),
    /** How long the light of a pile driver's blow lasts. */
    punchMs: num(150, 20, 600, 10, 'ms'),
    /** The width of the streak behind a weight that has been thrown. */
    flightWidth: num(20, 0, 60, 1, 'px'),
    /** The width of a hook's line. */
    lineWidth: num(2.2, 0.5, 8, 0.1, 'px'),
    /** The arcs that turn about an enemy that is staggered: how far out, and how fast. */
    staggerReach: num(1.35, 1, 3, 0.05, '×'),
    staggerDeg: num(300, 0, 1080, 20, '°/s'),
  },
};
