import { num } from './spec';

/**
 * The run's tuning (plan, Phase 3): the doors, the dark between rooms, what
 * clearing a room gives you, the salvage bay's bench, the lift and the shape
 * of the maps. tuning.ts takes these in, so they show in the debug panel
 * with the rest. What belongs to one sector, such as how many fights it has,
 * is in src/data/sectors.json.
 */
export const runSpec = {
  run: {
    /** An open door is a strip of floor against the wall: this long, along the wall... */
    doorWidth: num(96, 40, 160, 4, 'px'),
    /** ...and this deep. Moving the mech's centre onto it leaves the room. */
    doorDepth: num(36, 34, 60, 1, 'px'),
    /** How far inside the opposite wall the mech stands in the next room. */
    arriveInset: num(72, 40, 100, 2, 'px'),
    /** A door you stood in as it opened takes you only once you have pushed at it this long. */
    doorPushMs: num(400, 0, 2000, 50, 'ms'),
    /** Between rooms: the view goes dark over this long, the rooms swap... */
    darkOutMs: num(180, 0, 1000, 20, 'ms'),
    /** ...and the next one lights up over this long. The game waits for both. */
    darkInMs: num(240, 0, 1000, 20, 'ms'),
    /** How long after you enter a room its fight starts. Its doors are locked from the step you enter. */
    fightDelayMs: num(700, 0, 3000, 50, 'ms'),
    /** How long after you enter a room with a fight in it the door behind you begins to slam: the light is coming up by then... */
    slamMs: num(120, 0, 600, 10, 'ms'),
    /** ...and how long its bars take to meet, which is when the sound plays and the view shakes. */
    barMs: num(110, 20, 600, 10, 'ms'),
    /** The least time between two pushes at a locked door that rattle it and knock. */
    knockGapMs: num(500, 100, 2000, 50, 'ms'),
    /** The armour pips that clearing a room mends. It never repairs a part. */
    clearPips: num(1, 0, 6, 1, ''),
    /** The share of your full pips that clearing a boss room mends instead, rounded up. */
    bossMendShare: num(0.5, 0, 1, 0.05, ''),
    /** How long a destroyed boss takes to come apart, before its parts, the doors and the lift. */
    bossFallMs: num(1800, 0, 5000, 50, 'ms'),
    /** How many parts a boss drops, all different. */
    bossDrops: num(2, 0, 6, 1, ''),
    /** E uses the salvage bay's bench this close to it, from the mech's centre to its edge. */
    benchReach: num(44, 14, 120, 2, 'px'),
    /** The lift is a circle this big: E rides it when the mech's centre is on it. */
    liftRadius: num(48, 16, 120, 2, 'px'),
    /** The chance that a map's next room grows from any room so far, not the newest: more makes shorter, bushier maps. */
    mapBranch: num(0.8, 0, 1, 0.05, ''),
    /** The chance that a room goes where it touches two others, which makes a loop. */
    mapLoop: num(0.15, 0, 1, 0.05, ''),
    /** The chance that a fight or an elite room's layout is turned over left to right, and the same again top to bottom. */
    turnChance: num(0.5, 0, 1, 0.05, ''),
  },
  /** How often each prize comes up, against the others: see prizes.ts. */
  prizes: {
    arms: num(30, 0, 100, 1, ''),
    frame: num(20, 0, 100, 1, ''),
    systems: num(20, 0, 100, 1, ''),
    repair: num(20, 0, 100, 1, ''),
    cache: num(10, 0, 100, 1, ''),
    scrap: num(15, 0, 100, 1, ''),
    /** The pips a repair mends, on top of what any cleared room does and the one part it brings back. */
    repairPips: num(2, 0, 12, 1, ''),
  },
  /** Cover that gives way: see crates.ts. */
  crates: {
    /** The damage one takes before it breaks, from either side. */
    health: num(60, 5, 400, 5, ''),
    /** What one pip of an enemy shot does to one. Yours do their own damage. */
    pipDamage: num(6, 0, 60, 0.5, ''),
  },
  /** Near misses: see graze.ts. */
  graze: {
    /** A bullet that passes with its edge this close to your hitbox's edge counts. */
    reachPx: num(18, 0, 60, 1, 'px'),
    /** The heat it sheds... */
    heat: num(4, 0, 30, 0.5, ''),
    /** ...and what it takes off your back part's recharge. */
    rechargeMs: num(150, 0, 2000, 10, 'ms'),
    /** How long its spark shows. */
    sparkMs: num(250, 0, 1000, 10, 'ms'),
  },
};
