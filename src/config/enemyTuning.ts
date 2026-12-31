import { num } from './spec';

/**
 * The rules every enemy keeps to, for tuning.ts to take in. What belongs to
 * one kind of enemy, such as its health or how long it warns before it fires,
 * is in src/data/enemies.json, and an elite's traits are in elites.json.
 */
export const enemySpec = {
  enemies: {
    /**
     * How many enemies the sandbox keeps alive. Stress mode keeps none, and a
     * run's fights are in encounters.json. Lowering it removes none: the extra
     * ones are simply not replaced.
     */
    count: num(3, 0, 10, 1, ''),
    /** How long after one dies, or the sandbox starts, its replacement appears. */
    respawnMs: num(1500, 0, 10000, 100, 'ms'),
    /** How fast their bullets fly, as a share of what patterns.json says. The settings can slow them. */
    bulletSpeed: num(1, 0.4, 1.5, 0.05, '×'),
    /** How long a new enemy takes to appear before it moves, fires, hurts or can be hurt. */
    warmupMs: num(600, 0, 3000, 50, 'ms'),
    /** How long a boss takes instead, while a card gives its name. */
    bossWarmupMs: num(1800, 0, 5000, 50, 'ms'),
    /** A boss is set down at least this far from you, so that it arrives in view. */
    bossNear: num(210, 0, 400, 10, 'px'),
    /** And at most this far, when the room has a place that is. */
    bossFar: num(300, 0, 500, 10, 'px'),
    /** After a boss wakes it waits this long before its first attack begins. */
    bossGraceMs: num(500, 0, 3000, 50, 'ms'),
    /** New enemies appear at least this far from you, when the room has space. */
    spawnDistance: num(400, 0, 1000, 10, 'px'),
    /** An enemy can see you when a shot this big, in radius, could reach you past the cover. */
    sightRadius: num(6, 0, 20, 1, 'px'),
    /** One that circles you closes on its distance evenly over this last stretch, and at full speed outside it. */
    orbitBand: num(60, 10, 200, 5, 'px'),
    /** A hit of a burning shot carries the burn on if it comes within this long of the last. */
    burnGapMs: num(300, 50, 2000, 50, 'ms'),
    /** The most hits a burn builds up, and so the most it adds, in times its shot's `burns`. */
    burnMost: num(8, 1, 30, 1, ''),
    /** How long a boss stands still, unhurt, as each new phase begins. */
    phasePauseMs: num(1000, 0, 4000, 50, 'ms'),
    /** What fires from the room's edges never does so from an edge closer to you than this. */
    edgeClear: num(200, 0, 400, 10, 'px'),
    /** Enemies called in appear round whoever called them, this far from its edge. */
    summonGap: num(24, 0, 120, 2, 'px'),
    /** The second of a pair appears this far from the first, and to one side of it. */
    pairGap: num(190, 60, 400, 10, 'px'),
  },
};
