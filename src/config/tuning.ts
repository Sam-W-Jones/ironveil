import { color, fixed, num, valuesOf, type SpecGroups, type Values } from './spec';

/**
 * Every tunable number in the game lives here (handover working rule 7),
 * except content numbers (patterns, enemies, the room), which live in
 * src/data. Each entry gives its starting value and the range of its slider
 * in the debug panel: num(value, min, max, step, unit).
 *
 * The simulation never imports this file: the game passes the live values
 * into createWorld, so tests can build worlds from their own copies.
 */

/**
 * One synthesised sound: a tone that slides in pitch, with some hiss mixed
 * in, fading out over its length. The game picks each one's waveform.
 */
const sound = (volume: number, hz: number, ms: number, drop: number, noise: number) => ({
  volume: num(volume, 0, 1, 0.01, ''),
  /** The pitch it starts at. */
  hz: num(hz, 20, 4000, 10, 'Hz'),
  /** How long it takes to fade out. */
  ms: num(ms, 10, 1000, 10, 'ms'),
  /** The pitch it ends at, as a multiple of where it started. */
  drop: num(drop, 0.05, 2, 0.05, '×'),
  /** How loud the hiss is, against the tone. */
  noise: num(noise, 0, 1, 0.05, ''),
});

export const tuningSpec = {
  view: {
    /** Logical resolution in pixels. The canvas scales to fit the window. */
    width: fixed(960),
    height: fixed(540),
    /** Shown only where the room does not cover the view. */
    background: color('#0b0d12'),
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
  room: {
    floorColor: color('#0b0d12'),
    /** Faint floor lines, so movement is visible against the floor. */
    gridColor: color('#141a23'),
    /** Distance between floor lines; 0 hides them. */
    gridSpacing: num(64, 0, 256, 8, 'px'),
    gridLineWidth: num(1, 0.5, 4, 0.5, 'px'),
    wallColor: color('#202836'),
    coverColor: color('#171d27'),
    coverEdgeColor: color('#344055'),
    /** Outline around cover blocks. */
    coverEdgeWidth: num(2, 0, 8, 0.5, 'px'),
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
    /**
     * Both arms aim their shots at the pointer, so the two streams meet
     * there. A pointer closer than this to the mech's centre is too close to
     * aim at: the arms fire straight ahead instead.
     */
    convergeMin: num(48, 0, 200, 4, 'px'),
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
  },
  /**
   * Armour pips come from the core: see parts.json. Once they are gone, each
   * hit knocks a part offline, and once all are offline the next downs the mech.
   */
  armour: {
    /** How long the mech cannot be hit after a hit, counted from the hit. */
    hitInvulnMs: num(1000, 0, 3000, 50, 'ms'),
    /** How long the room waits after the mech goes down before it resets. */
    resetDelayMs: num(1000, 0, 5000, 100, 'ms'),
  },
  /** What an offline part can still do. An offline head or back does nothing. */
  offline: {
    /** An offline arm fires one bullet of its pattern a shot, uncharged, at most this often... */
    armFireRate: num(2, 0.25, 12, 0.25, '/s'),
    /** ...and each shot adds at most this much heat. */
    armHeat: num(3, 0, 30, 1, ''),
    /** Offline legs walk at this share of their speed... */
    legsSpeedShare: num(0.6, 0.1, 1, 0.05, ''),
    /** ...and their dash cooldown is this many times as long. */
    legsCooldownScale: num(2, 1, 5, 0.25, '×'),
    /** An offline core holds this share of its heat capacity. */
    coreHeatShare: num(0.5, 0.1, 1, 0.05, ''),
  },
  enemies: {
    /**
     * How many enemies the room keeps alive. Stress mode keeps none. Lowering
     * it removes none: the extra ones are simply not replaced.
     */
    count: num(3, 0, 10, 1, ''),
    /** How long after one dies, or the room starts, its replacement appears. */
    respawnMs: num(1500, 0, 10000, 100, 'ms'),
    /** How long a new enemy flashes before it moves, fires, hurts or can be hurt. */
    warmupMs: num(600, 0, 3000, 50, 'ms'),
    /** New enemies appear at least this far from you, when the room has space. */
    spawnDistance: num(400, 0, 1000, 10, 'px'),
  },
  mech: {
    /** The body: its size comes from the core, and each part's shape from its own data. See parts.json. */
    bodyColor: color('#5b6678'),
    /** The edge of the body, and the legs, head and back. */
    edgeColor: color('#8794a8'),
    edgeWidth: num(2, 0, 6, 0.5, 'px'),
    /** The arms' barrels. Their length and width come from each arm: see parts.json. */
    barrelColor: color('#a9b4c4'),
    /** A charging arm's glow at the tip of its barrel, which grows to chargeRadius at full charge. */
    chargeColor: color('#ffc23d'),
    chargeRadius: num(7, 0, 20, 0.5, 'px'),
    /** How see-through the mech is during a dash or after a hit. 1 shows no change. */
    invulnerableAlpha: num(0.5, 0, 1, 0.05, ''),
    /** An offline part, in place of its usual colour. */
    offlineColor: color('#2f343d'),
    /** A hit covers the mech in this colour, which fades out over hitFlashMs. */
    hitColor: color('#ff6a2a'),
    /** How long that flash takes to fade. 0 shows none. */
    hitFlashMs: num(150, 0, 1000, 10, 'ms'),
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
   * next volley, on the floor under every mech. It fades in as the volley nears.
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
    /** Rust browns: a salvage frame, set apart from your grey mech. */
    bodyColor: color('#5e4434'),
    edgeColor: color('#a8744c'),
    edgeWidth: num(2, 0, 6, 0.5, 'px'),
    /** Its gun, drawn from its centre to its edge toward you. Its bullets start at the tip. */
    barrelWidth: num(6, 1, 16, 1, 'px'),
    barrelColor: color('#c69a6d'),
    /** How see-through a new Husk is in the off half of its flash. 1 shows no flash. */
    warmupAlpha: num(0.2, 0, 1, 0.05, ''),
    /** How long each half of that flash lasts. */
    blinkMs: num(100, 20, 500, 10, 'ms'),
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
    hitFlashMs: num(80, 0, 500, 10, 'ms'),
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
  hud: {
    /** Distance from the HUD to the edges of the screen. */
    margin: num(16, 0, 64, 1, 'px'),
    /** The dash bar, bottom left: it fills as the dash recharges. */
    dashWidth: num(48, 8, 200, 2, 'px'),
    dashHeight: num(6, 2, 24, 1, 'px'),
    dashReadyColor: color('#e0a43c'),
    dashChargingColor: color('#566174'),
    /** The pulse's bar, right of the dash bar, with a back part fitted: pulse.color once ready. */
    pulseWidth: num(48, 8, 200, 2, 'px'),
    /** The heat bar, just above the dash bar: it fills as the gun heats up. */
    heatWidth: num(96, 8, 300, 2, 'px'),
    heatHeight: num(6, 2, 24, 1, 'px'),
    heatColor: color('#d0782f'),
    /** The part of the heat bar the parts' heat loads fill: the heat never cools below it. */
    heatFloorColor: color('#7a4a2a'),
    /** The heat bar's colour while an overheat locks the gun. */
    overheatColor: color('#8f3324'),
    /** The armour pips, a row of squares just above the heat bar. */
    pipSize: num(10, 4, 32, 1, 'px'),
    pipGap: num(4, 0, 16, 1, 'px'),
    pipColor: color('#9fb4cc'),
    /**
     * The slot marks, a row just above the pips: core, legs, left arm, right
     * arm, head and back. Lit while the part works, dark once it is offline,
     * an outline where the slot is empty.
     */
    slotSize: num(8, 3, 24, 1, 'px'),
    slotGap: num(3, 0, 16, 1, 'px'),
    slotColor: color('#9fb4cc'),
    slotOfflineColor: color('#4a2c28'),
    slotEmptyColor: color('#3a4352'),
    /** A part lost to a hit: its mark starts in mech.hitColor and fades to dark over this long. 0 shows no flash. */
    lostFlashMs: num(1000, 0, 3000, 50, 'ms'),
    /** The space between the rows of the HUD: slot marks, pips, heat bar and dash bar. */
    barGap: num(4, 0, 32, 1, 'px'),
    /** The empty part of a bar. */
    trackColor: color('#1a202b'),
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
  },
  sound: {
    /**
     * Everything you hear, drone included. Sound starts on your first key
     * press or click. Mute is a switch in the panel.
     */
    volume: num(0.5, 0, 1, 0.05, ''),
    /** The limit, so rapid fire never piles up: at most this many of one sound at once... */
    maxVoices: num(3, 1, 8, 1, ''),
    /** ...and none closer together than this. A sound past either limit is skipped. */
    minGapMs: num(40, 0, 200, 5, 'ms'),
    /** How fast each sound, and each volume change, fades in, so none of them clicks. */
    attackMs: num(2, 0, 20, 1, 'ms'),
    /** Hiss is muffled above this multiple of its sound's pitch. */
    noiseCutoff: num(4, 1, 16, 0.5, '×'),
  },
  drone: {
    /** A low hum under everything, from your first key press or click. */
    volume: num(0.18, 0, 1, 0.01, ''),
    /** Its pitch. A second voice sits detuneCents above it, so the two beat slowly. */
    hz: num(55, 20, 200, 1, 'Hz'),
    detuneCents: num(8, 0, 50, 1, '¢'),
    /** A filter muffles it above this pitch... */
    cutoffHz: num(180, 40, 2000, 10, 'Hz'),
    /** ...swinging this far either way, wobbleHz times a second. */
    wobbleDepthHz: num(60, 0, 1000, 10, 'Hz'),
    wobbleHz: num(0.12, 0, 2, 0.01, 'Hz'),
  },
  /** Your gun, each shot. */
  shotSound: sound(0.2, 900, 60, 0.35, 0.15),
  /** An enemy's gun, each volley. */
  enemyShotSound: sound(0.1, 260, 120, 0.6, 0.1),
  /** Your bullet hitting an enemy. */
  hitSound: sound(0.3, 160, 80, 0.5, 0.5),
  /** You taking a hit. */
  hurtSound: sound(0.5, 110, 300, 0.3, 0.6),
  /** An enemy dying. */
  killSound: sound(0.4, 70, 450, 0.4, 0.7),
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
