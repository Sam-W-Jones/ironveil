import { beamSpec } from './beamTuning';
import { bodySpec } from './bodyTuning';
import { codexSpec } from './codexTuning';
import { enemySpec } from './enemyTuning';
import { flightSpec } from './flightTuning';
import { inputSpec } from './inputTuning';
import { launchSpec } from './launchTuning';
import { lightSpec } from './lightTuning';
import { meleeSounds } from './meleeSounds';
import { meleeSpec } from './meleeTuning';
import { musicSpec } from './musicTuning';
import { offlinePartSpec, partSpec } from './partTuning';
import { refitSpec } from './refitTuning';
import { runHudSpec } from './runHudTuning';
import { runSpec } from './runTuning';
import { scarSpec } from './scarTuning';
import { sceneSpec } from './sceneTuning';
import { soundSpec } from './soundTuning';
import { color, fixed, num, valuesOf, type SpecGroups, type Values } from './spec';
import { stageSpec } from './stageTuning';
import { strangeSoundSpec } from './strangeSoundTuning';
import { strangeSpec } from './strangeTuning';
import { telegraphSpec } from './telegraphTuning';
import { gearSoundSpec } from './gearSoundTuning';
import { togetherSpec } from './togetherTuning';
import { treadSpec } from './treadTuning';
import { veilSpec } from './veilTuning';
import { wordsSpec } from './wordsTuning';

/**
 * Every tunable number in the game lives here (handover working rule 7),
 * except content numbers (patterns, enemies, the room), which live in
 * src/data. Most groups have a file of their own beside this one, named after
 * what it tunes, and are taken in below. Each entry gives its starting value
 * and the range of its slider in the debug panel: num(value, min, max, step,
 * unit).
 *
 * The simulation never imports this file: the game passes the live values
 * into createWorld, so tests can build worlds from their own copies.
 */

export const tuningSpec = {
  view: {
    /** Logical resolution in pixels. The canvas scales to fit the window. */
    width: fixed(960),
    height: fixed(540),
    /** Shown only where the room does not cover the view. */
    background: color('#050506'),
  },
  loop: {
    /**
     * The most simulation steps one drawn frame may run. When the game falls
     * further behind than this, it slows down rather than jumping ahead.
     */
    maxStepsPerFrame: num(4, 1, 10, 1, 'steps'),
    /**
     * A gap between frames within this many ms of one step (16.67 ms) counts
     * as exactly one step, so timer jitter on a 60 Hz screen never causes a
     * frame with zero or two steps.
     */
    snapMs: num(1, 0, 4, 0.25, 'ms'),
  },
  /** Walking speed comes from the legs: see parts.json. */
  player: {
    /**
     * The size of the mech's body against walls and cover. Bullets will use
     * the much smaller hitbox at the cockpit instead.
     */
    bodyRadius: num(14, 4, 32, 1, 'px'),
    /**
     * The cockpit, the only part of the mech that bullets can hit. It is
     * drawn at this size as a bright dot above everything else.
     */
    hitboxRadius: num(4, 1, 16, 0.5, 'px'),
  },
  /**
   * Where the arms sit, and where their shots meet. Each arm's fire rate,
   * heat and barrel come from its part: see parts.json.
   */
  arms: {
    /** How far each arm sits to the side of the mech's centre. Its barrel runs forward from there. */
    spread: num(11, 0, 16, 1, 'px'),
    /** How far ahead of the centre an arm fitted in place of the head sits, on the centre line... */
    headAhead: num(4, 0, 16, 1, 'px'),
    /** ...and how far behind it one on the back does. Few cores take either. */
    backBehind: num(6, 0, 16, 1, 'px'),
    /**
     * Both arms aim their shots at the pointer, so the two streams meet
     * there. A pointer closer than this to the mech's centre is too close to
     * aim at: the arms fire straight ahead instead.
     */
    convergeMin: num(48, 0, 200, 4, 'px'),
    /**
     * A press this long before an arm is ready still fires it, the moment it is:
     * or this share of its own beat before, if that is longer. At 0.6 a slow arm
     * fires as often for clicks at any pace as it does held, within a tenth.
     */
    pressMs: num(160, 0, 500, 10, 'ms'),
    pressShare: num(0.6, 0, 1, 0.05, ''),
    /** How far a beam follows your aim while it stands. Past this it stays as it was fired, or a flick would sweep the room with it. */
    beamTurnDeg: num(6, 0, 180, 1, '°'),
  },
  /**
   * How weight slows the mech. Each part above the legs weighs something,
   * and the legs carry a share of that at full speed: see parts.json.
   */
  weight: {
    /** The share of walking speed and dash distance lost for each unit of weight over what the legs carry. */
    slowPerUnit: num(0.04, 0, 0.25, 0.01, ''),
    /** The least share of its speed and dash distance an overloaded mech keeps. */
    minSpeedShare: num(0.5, 0.05, 1, 0.05, ''),
  },
  /** The dash's distance, timing and cooldown come from the legs: see parts.json. */
  dash: {
    /**
     * A press up to this long before the dash is ready is kept, and dashes
     * the moment it is. 0 drops any press made too early.
     */
    bufferMs: num(100, 0, 500, 10, 'ms'),
  },
  /**
   * Heat capacity and cooling come from the core, and fire rate and heat per
   * shot from each arm: see parts.json.
   */
  heat: {
    /** How long an overheat locks both arms. The heat drains to its floor over this time. */
    lockoutMs: num(1500, 0, 5000, 100, 'ms'),
    /**
     * Easing off must beat holding the trigger, and the lockout drains faster
     * than any core cools. So a gun with no shot for this long is rested...
     */
    restMs: num(520, 0, 2000, 10, 'ms'),
    /** ...and cools this many times as fast as its core's rate says. */
    restCool: num(12, 1, 20, 1, '×'),
  },
  /**
   * Armour pips come from the core: see parts.json. Once they are gone, each
   * hit knocks a part offline, and once all are offline the next downs the mech.
   */
  armour: {
    /** How long the mech cannot be hit after a hit, counted from the hit. */
    hitInvulnMs: num(1000, 0, 3000, 50, 'ms'),
    /** How long the room waits after the mech goes down before the sandbox resets, or a run ends. */
    resetDelayMs: num(1000, 0, 5000, 100, 'ms'),
  },
  /** What an offline part can still do. An offline head or back does nothing. */
  offline: {
    /** An offline arm fires one bullet of its pattern a shot, at most this often... */
    armFireRate: num(2, 0.25, 12, 0.25, '/s'),
    /** ...and each shot adds at most this much heat. */
    armHeat: num(3, 0, 30, 1, ''),
    /** Offline legs walk at this share of their speed... */
    legsSpeedShare: num(0.6, 0.1, 1, 0.05, ''),
    /** ...and their dash cooldown is this many times as long. */
    legsCooldownScale: num(2, 1, 5, 0.25, '×'),
    /** An offline core holds this share of its heat capacity. */
    coreHeatShare: num(0.5, 0.1, 1, 0.05, ''),
    ...offlinePartSpec,
  },
  /** Parts on the floor, from dead Husks and your refits. */
  salvage: {
    /** The chance each Husk you kill in the sandbox drops a part, picked evenly from every part. A run goes by loot.json. */
    dropChance: num(0.3, 0, 1, 0.05, ''),
    /**
     * E opens the bay on a part whose centre is this close to the mech's. In a
     * run, once the fight is over, any part in the room will do.
     */
    reach: num(28, 4, 120, 2, 'px'),
    /** The most parts on the floor at once. A new one past this removes the oldest. */
    maxOnFloor: num(24, 1, 100, 1, ''),
    /** Each part lies in the shape it has on the mech, at this scale. A long one is drawn smaller, to fit `fit` times its ring's radius. */
    scale: num(1.5, 0.2, 3, 0.05, '×'),
    fit: num(2.6, 1, 6, 0.1, '×'),
    /** A loose part's ring is this many times ringRadius, which the part's size asks for. A stand's is not. */
    looseRing: num(1.3, 1, 2, 0.05, '×'),
    /** A part on one of the bay's stands is drawn at this scale and fit instead, so that it sits on its plinth. */
    standScale: num(1, 0.2, 3, 0.05, '×'),
    standFit: num(1.9, 1, 6, 0.1, '×'),
    /** How fast a part on the floor turns, and how much faster the one within reach does. */
    turn: num(0.5, 0, 4, 0.1, 'rad/s'),
    reachTurn: num(1.4, 0, 6, 0.1, 'rad/s'),
    /** A new part flies this long from the wreck to its place, up as high as `throwHeight`. */
    throwMs: num(400, 0, 2000, 20, 'ms'),
    throwHeight: num(34, 0, 120, 2, 'px'),
    /** The faint column over a prototype or Veil-touched part: its height and how strong it is. */
    columnPx: num(46, 0, 160, 2, 'px'),
    columnAlpha: num(0.2, 0, 1, 0.02, ''),
    /** A prototype's ring is broken, with gaps of this many radians. A military part's second ring sits this far in, as a share of the first. */
    gap: num(0.5, 0.05, 1.5, 0.05, 'rad'),
    innerRing: num(0.72, 0.3, 0.95, 0.01, ''),
    /** How far a Veil-touched part's ring wavers, as a share of its radius, and how fast. */
    waver: num(0.14, 0, 0.5, 0.01, ''),
    waverRate: num(2.4, 0, 10, 0.1, '/s'),
    /** The ring round it, which is stronger while the part is within reach. */
    color: color('#9db8e8'),
    ringRadius: num(20, 4, 60, 1, 'px'),
    ringWidth: num(1.5, 0.5, 6, 0.5, 'px'),
    ringAlpha: num(0.35, 0, 1, 0.05, ''),
    reachAlpha: num(1, 0, 1, 0.05, ''),
  },
  ...enemySpec,
  mech: {
    /** How see-through the mech is during a dash or after a hit. 1 shows no change. */
    invulnerableAlpha: num(0.5, 0, 1, 0.05, ''),
    /** How long a mech that goes down takes to burn away. */
    fallMs: num(800, 0, 3000, 50, 'ms'),
    /** A hit covers the mech in this colour, which fades out over hitFlashMs. */
    hitColor: color('#ff6a2a'),
    /** How long that flash takes to fade. 0 shows none. */
    hitFlashMs: num(150, 0, 3000, 10, 'ms'),
  },
  hitbox: {
    /** The cockpit dot. White is reserved for it: nothing else may use it. */
    color: color('#ffffff'),
    /** A dark ring round the dot, so it stays visible over bright things. */
    outlineColor: color('#0b0d12'),
    outlineWidth: num(1.5, 0, 4, 0.5, 'px'),
  },
  /**
   * The scanner's warnings: a line from an enemy along each bullet of its
   * next volley, under every bullet. It fades in as the volley nears.
   */
  scanner: {
    color: color('#9be04a'),
    length: num(140, 20, 600, 10, 'px'),
    width: num(2, 0.5, 8, 0.5, 'px'),
    /** How strong a warning is in the step before its volley. */
    alpha: num(0.7, 0.05, 1, 0.05, ''),
  },
  /** The pulse: a ring that grows out to the pulse's radius and fades. */
  pulse: {
    color: color('#b48cff'),
    ringMs: num(250, 50, 1000, 10, 'ms'),
    ringWidth: num(3, 1, 12, 0.5, 'px'),
  },
  husk: {
    /**
     * The spawn warning: a ring round a new Husk that closes onto its edge as
     * it warms up, so it is fully closed when the Husk starts to act.
     */
    warningColor: color('#c98a52'),
    /** How big the ring starts, as a multiple of the Husk's radius. 1 shows a ring that never closes. */
    warningScale: num(3, 1, 6, 0.25, '×'),
    /** 0 shows no ring. */
    warningWidth: num(2, 0, 8, 0.5, 'px'),
    /** Your hit turns its body this colour, fading back over hitFlashMs. Its death burst uses it too. */
    hitColor: color('#e8b98a'),
    hitFlashMs: num(80, 0, 2000, 10, 'ms'),
    /** Where a Husk dies, a ring grows from its edge to deathScale times its radius and fades out over deathMs. 0 shows none. */
    deathMs: num(300, 0, 2000, 10, 'ms'),
    deathScale: num(2.5, 1, 6, 0.25, '×'),
    deathWidth: num(3, 0, 8, 0.5, 'px'),
  },
  bullets: {
    /** Enemy bullets. Hot pink is reserved for them: nothing else may use it. */
    enemyColor: color('#ff2d8a'),
    /** Your bullets. Cyan is reserved for them. */
    playerColor: color('#2de2ff'),
    /** How far an enemy bullet's glow reaches, as a multiple of its radius. 1 is no glow. */
    enemyGlowSize: num(2.5, 1, 4, 0.25, '×'),
    /** How strong that glow is next to the bullet. It fades to nothing at its edge. */
    enemyGlowAlpha: num(0.4, 0, 1, 0.05, ''),
    /** Your bullets glow less, so the bullets you must dodge stand out most. */
    playerGlowSize: num(2, 1, 4, 0.25, '×'),
    playerGlowAlpha: num(0.3, 0, 1, 0.05, ''),
    /** A bullet with a range fades out over this last stretch of it. 0 for no fade. */
    rangeFadePx: num(60, 0, 300, 5, 'px'),
    lifeFadeMs: num(150, 0, 1000, 10, 'ms'),
  },
  stress: {
    /**
     * Stress mode (?stress=N in the URL) keeps N enemy bullets flying, each
     * at a speed picked evenly between these two.
     */
    speedMin: num(120, 0, 600, 10, 'px/s'),
    speedMax: num(220, 0, 600, 10, 'px/s'),
    radius: num(5, 1, 16, 0.5, 'px'),
  },
  /**
   * The HUD, bottom left: a label and a thin bar for each row, as in the
   * refit bay, on a dark backing. Every length here is half as large again
   * as it was before Phase 7, and the HUD size setting scales them all from
   * here. No grey here is near white, which is the hitbox's alone.
   */
  hud: {
    /** Distance from the HUD to the edges of the screen. */
    margin: num(24, 0, 64, 1, 'px'),
    /** The distance from one row to the next. */
    rowGap: num(19, 6, 40, 1, 'px'),
    /** The labels, and how far the bars stand from their left ends. */
    labelSize: num(13, 5, 24, 0.5, 'px'),
    labelWidth: num(102, 0, 180, 1, 'px'),
    /** The least they are, in the same pixels, whatever the HUD size: the Text setting makes this larger, and their rows with them. */
    labelLeast: num(13, 5, 24, 0.5, ''),
    textColor: color('#b6b6b0'),
    barWidth: num(170, 20, 300, 2, 'px'),
    barHeight: num(3, 1, 16, 0.5, 'px'),
    /** The empty part of a bar. */
    trackColor: color('#333337'),
    /** The dash's bar once it is ready. The pulse's is pulse.color. */
    readyColor: color('#b9b9b4'),
    /** Either bar while it recharges. */
    chargingColor: color('#6a6a68'),
    heatColor: color('#ff6200'),
    /** The part of the heat bar the parts' heat loads fill: the heat never cools below it. */
    heatFloorColor: color('#8a3a0c'),
    /** The heat bar's colour while an overheat locks the arms. */
    overheatColor: color('#b3200c'),
    /** The armour pips: the bar's width in as many pieces. */
    pipHeight: num(6, 1, 24, 0.5, 'px'),
    pipGap: num(4.5, 0, 24, 0.5, 'px'),
    pipColor: color('#b9b9b4'),
    /**
     * The slot marks: core, legs, left arm, right arm, head and back. Lit
     * while the part works, dark once it is offline, an outline where the
     * slot is empty.
     */
    slotSize: num(9, 3, 32, 1, 'px'),
    slotGap: num(6, 0, 24, 1, 'px'),
    slotColor: color('#b9b9b4'),
    slotOfflineColor: color('#5a2412'),
    slotEmptyColor: color('#4a4a4e'),
    /** A part lost to a hit: its mark starts in mech.hitColor and fades to dark over this long. 0 shows no flash. */
    lostFlashMs: num(1000, 0, 3000, 50, 'ms'),
    /**
     * The dark patch behind the rows and behind the map, in the view's
     * background colour: how dark it is, how far it reaches past what it
     * holds, and how far its edge is feathered. 0 shade shows none.
     */
    shade: num(0.55, 0, 1, 0.05, ''),
    shadePad: num(12, 0, 40, 1, 'px'),
    shadeSoft: num(8, 0, 30, 1, 'px'),
  },
  camera: {
    /**
     * How far the view leans toward the cursor, as a share of the cursor's
     * distance from the middle of the screen. 0 keeps the mech centred.
     */
    lean: num(0.25, 0, 1, 0.05, ''),
    /** The furthest the view leans, however far the cursor goes. */
    leanMax: num(80, 0, 240, 5, 'px'),
    /**
     * How quickly the lean follows the cursor: the time to cover about two
     * thirds of the way. 0 follows at once.
     */
    leanSmoothMs: num(80, 0, 500, 10, 'ms'),
    /**
     * A boss that wakes out of sight draws the view to it: with this much floor
     * round it, but the mech at least this far inside the view's edge. The time
     * is to cover about two thirds of the way, there and back.
     */
    bossLookPad: num(60, 0, 160, 5, 'px'),
    bossLookKeep: num(40, 0, 200, 5, 'px'),
    bossLookMs: num(260, 0, 1000, 10, 'ms'),
    /** How far a hit on you throws the view, and how long it takes to settle. The settings can turn it off. */
    shake: num(5, 0, 30, 0.5, 'px'),
    shakeMs: num(260, 0, 1000, 10, 'ms'),
  },
  ...stageSpec,
  ...flightSpec,
  ...bodySpec,
  ...beamSpec,
  ...treadSpec,
  ...scarSpec,
  ...sceneSpec,
  ...telegraphSpec,
  ...togetherSpec,
  ...gearSoundSpec,
  ...lightSpec,
  ...inputSpec,
  ...refitSpec,
  ...codexSpec,
  ...runSpec,
  ...runHudSpec,
  ...partSpec,
  ...meleeSpec,
  ...meleeSounds,
  ...strangeSpec,
  ...strangeSoundSpec,
  ...veilSpec,
  ...soundSpec,
  ...musicSpec,
  ...launchSpec,
  ...wordsSpec,
  debug: {
    /** How many recent frames the panel's frame times average over. */
    frameSamples: fixed(120),
    /** How many recent frames' times the stress tests can read: 40 s at 60 a second. */
    frameLog: fixed(2400),
    /** How often the open panel refreshes its status lines. */
    refreshMs: num(250, 100, 1000, 50, 'ms'),
  },
} satisfies SpecGroups;

export type Tuning = Values<typeof tuningSpec>;

/** A fresh copy of the starting values. */
export const defaultTuning = (): Tuning => valuesOf(tuningSpec);

/** The live values. The debug panel changes these while the game runs. */
export const tuning: Tuning = defaultTuning();
