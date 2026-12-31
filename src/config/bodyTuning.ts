import { num } from './spec';

/**
 * How the whole body of a mech answers to what happens to it: one cause runs
 * through hips, chest, shoulders, arms and head, each a little later than the
 * last. All of it is for show. The hitbox, where a shot starts and how soon
 * the mech moves are the simulation's, and nothing here touches them.
 *
 * A time is about how long a part takes to get there. A `settle` of 1 stops
 * it there; the nearer to 0, the longer it swings.
 */
export const bodySpec = {
  body: {
    /** How much of all this there is, and how much of a dash's spins and folds. The setting against shaking leaves `calmShare` of the first and none of the second. */
    amount: num(1, 0, 2, 0.05, '×'),
    spins: num(1, 0, 1, 0.05, '×'),
    calmShare: num(0.3, 0, 1, 0.05, ''),
    /** How far it tips, from its feet to its head, at full speed; how much further into a change of speed, and how long that lasts; and the most of the two. */
    runDeg: num(25, 0, 60, 1, '°'),
    throwDeg: num(27, 0, 60, 1, '°'),
    throwMs: num(170, 20, 800, 10, 'ms'),
    /** How much harder it is thrown by stopping than by setting off: it swings its legs forward and lies back on them. */
    brake: num(1.55, 0.5, 4, 0.05, '×'),
    mostDeg: num(66, 10, 85, 1, '°'),
    /** What a change of speed does to it at once, so that it moves on the first frame, in radians a second. */
    startKick: num(8, 0, 20, 0.5, '/s'),
    /** The most speed any blow can leave it with: what keeps a mech that is hit often from shivering. */
    mostKick: num(13, 1, 30, 0.5, '/s'),
    hipMs: num(120, 20, 600, 5, 'ms'),
    hipSettle: num(0.52, 0.1, 1.5, 0.02, ''),
    /** The chest comes after the hips, and bends this much further than they do. */
    curl: num(0.2, 0, 1, 0.05, ''),
    chestMs: num(95, 20, 600, 5, 'ms'),
    chestSettle: num(0.42, 0.1, 1.5, 0.02, ''),
    /** How much of its lean the neck takes back, to look where it aims, and how late it is. */
    gaze: num(0.62, 0, 1, 0.02, ''),
    neckMs: num(110, 20, 600, 5, 'ms'),
    /** How far its legs are thrown the other way by a change of speed: ahead of it as it brakes. */
    legDeg: num(48, 0, 90, 1, '°'),
    legMs: num(150, 20, 800, 10, 'ms'),
    legSettle: num(0.42, 0.1, 1.5, 0.02, ''),
  },
  /** How it turns to a new aim: the head first, then the shoulders, then the arms and the hips. */
  turning: {
    headMs: num(42, 10, 400, 2, 'ms'),
    chestMs: num(105, 10, 600, 5, 'ms'),
    chestSettle: num(0.6, 0.1, 1.5, 0.02, ''),
    /** The same while it fires. */
    firingMs: num(60, 10, 600, 5, 'ms'),
    /** The arms go past, and come back. */
    armMs: num(125, 10, 600, 5, 'ms'),
    armSettle: num(0.44, 0.1, 1.5, 0.02, ''),
    /** With a gun in one hand alone, how far that shoulder leads. */
    leadDeg: num(24, 0, 60, 1, '°'),
    /** How far it leans into a turn of its aim, for each turn a second. */
    leanDeg: num(5, 0, 30, 0.5, '°'),
    /** How long a gun stays on its line after a shot, and how long it takes to come off it. */
    holdMs: num(300, 0, 2000, 10, 'ms'),
    easeMs: num(150, 10, 1000, 10, 'ms'),
    /** How firmly it is held there between fights, and how far its muzzle then dips. */
    readyHold: num(0.55, 0, 1, 0.05, ''),
    readyDip: num(9, 0, 60, 1, '°'),
  },
  /** What a shot does. A gun is as heavy as its weight and its fire rate say: the heaviest is 1. */
  recoil: {
    /** How far the gun goes back along its line, in pixels, and how long it takes to come home. */
    slidePx: num(9, 0, 24, 0.5, 'px'),
    slideMs: num(75, 10, 400, 5, 'ms'),
    /** How fast it throws the hips and the chest back, and turns that shoulder. */
    hips: num(5, 0, 20, 0.5, '/s'),
    chest: num(9, 0, 30, 0.5, '/s'),
    turn: num(13, 0, 40, 0.5, '/s'),
    /** A gun that fires fast leans on it instead: how far, at the most, and how soon a gun counts as fresh again. */
    pressDeg: num(9, 0, 30, 1, '°'),
    freshMs: num(420, 10, 2000, 10, 'ms'),
    /** Charging: how far it leans into the gun, and how far that is drawn back. */
    braceDeg: num(15, 0, 45, 1, '°'),
    drawPx: num(5, 0, 20, 0.5, 'px'),
    /** How fast a hit throws it away from where it came from. */
    hit: num(8, 0, 25, 0.5, '/s'),
  },
  /** What hangs free on it: an arm with nothing in it, and what is on its back. */
  loose: {
    /** How far a free arm trails at full speed, how far it swings out in a turn, and how it swings. */
    armDeg: num(64, 0, 110, 1, '°'),
    armOutDeg: num(20, 0, 60, 1, '°'),
    armMs: num(170, 20, 1000, 10, 'ms'),
    armSettle: num(0.3, 0.1, 1.5, 0.02, ''),
    /** How far what is on its back may swing, and how it does. */
    packDeg: num(13, 0, 45, 1, '°'),
    packMs: num(75, 20, 600, 5, 'ms'),
    packSettle: num(0.24, 0.05, 1.5, 0.01, ''),
    /** The tips of its aerials and fins: how far they bend, and how they whip. */
    whip: num(1.6, 0, 5, 0.1, '×'),
    whipMs: num(60, 10, 400, 5, 'ms'),
    whipSettle: num(0.13, 0.05, 1.5, 0.01, ''),
  },
  /** Standing still. */
  idle: {
    /** How long it takes to come to rest. */
    afterMs: num(900, 0, 5000, 50, 'ms'),
    /** How far its weight goes from one side to the other, and how long that takes. */
    shiftDeg: num(8, 0, 20, 0.5, '°'),
    shiftMs: num(4600, 500, 20000, 100, 'ms'),
    /** How far it looks about, and how long it looks one way. */
    glanceDeg: num(48, 0, 80, 1, '°'),
    glanceMs: num(1900, 200, 10000, 100, 'ms'),
    /** How far it lets its guns down. */
    lowerDeg: num(24, 0, 70, 1, '°'),
  },
  /** Bodies that stand on more than two legs, or on tracks: what they carry is thrown the way it was going. */
  heavy: {
    runDeg: num(12, 0, 45, 1, '°'),
    throwDeg: num(21, 0, 60, 1, '°'),
    startKick: num(5, 0, 20, 0.5, '/s'),
    /** What carries it goes over with it: how far. */
    hullDeg: num(8, 0, 25, 1, '°'),
    hullMs: num(130, 20, 600, 5, 'ms'),
    hullSettle: num(0.3, 0.1, 1.5, 0.02, ''),
    /** How far it sways over the feet that are down, and how far it sinks as others land. */
    swayDeg: num(6, 0, 25, 0.5, '°'),
    sinkPx: num(3.5, 0, 12, 0.5, 'px'),
  },
  /** A dash is a pose, and each kind of legs has its own. */
  dashPose: {
    /** How soon it is in it, and how soon out of it. */
    intoMs: num(38, 5, 300, 1, 'ms'),
    outMs: num(110, 10, 600, 5, 'ms'),
    /** How far the end of one throws it back, next to a stop from full speed. */
    brake: num(1.5, 0, 4, 0.05, '×'),
    /** Two legs: a lunge, flat out, one knee drawn up. */
    lungeDeg: num(64, 0, 85, 1, '°'),
    /** Sprint legs: how far over, and how long one turn about its own length takes. */
    spinDeg: num(48, 0, 85, 1, '°'),
    spinMs: num(280, 60, 1000, 10, 'ms'),
    /** Hover legs: how far it lies over to each side of a carve, and how far its legs swing out. */
    carveDeg: num(46, 0, 80, 1, '°'),
    carveLegDeg: num(50, 0, 90, 1, '°'),
    /** Slip legs: how narrow and how tall it is drawn on the way. */
    slipWide: num(0.2, 0.05, 1, 0.05, '×'),
    slipTall: num(1.22, 0.5, 2, 0.02, '×'),
    /** Four legs: how high it leaps. The picture of its body stays on the hitbox: the floor falls away under it. */
    leapPx: num(26, 0, 60, 1, 'px'),
    leapMs: num(300, 60, 1000, 10, 'ms'),
    /** Six legs: how far it goes down in front as they all push. */
    shoveDeg: num(15, 0, 40, 1, '°'),
    shovePx: num(8, 0, 20, 0.5, 'px'),
    /** How far out behind it their feet push, in lengths of its own model: a mech is ten tall. */
    strideOut: num(2.3, 0, 4, 0.1, ''),
    /** Tracks: how far its nose goes down, and then up. */
    lurchDeg: num(15, 0, 40, 1, '°'),
  },
};
