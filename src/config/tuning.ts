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
  player: {
    /** Movement starts and stops at once: there is no speeding up or slowing down. */
    moveSpeed: num(220, 0, 600, 5, 'px/s'),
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
  dash: {
    /** How far a dash goes, unless a wall or cover is in the way. */
    distance: num(140, 0, 400, 5, 'px'),
    /** How long a dash takes. The movement keys do nothing until it ends. */
    durationMs: num(180, 0, 600, 10, 'ms'),
    /** How long the mech cannot be hit, counted from the start of the dash. */
    invulnMs: num(200, 0, 1000, 10, 'ms'),
    /** The time from the start of one dash to the earliest start of the next. */
    cooldownMs: num(900, 0, 3000, 50, 'ms'),
    /**
     * A press up to this long before the dash is ready is kept, and dashes
     * the moment it is. 0 drops any press made too early.
     */
    bufferMs: num(100, 0, 500, 10, 'ms'),
  },
  weapon: {
    /**
     * Shots a second while the left button is held. At 60 steps a second, 8
     * shots a second come 8 and 7 steps apart in turn.
     */
    fireRate: num(8, 1, 30, 0.5, '/s'),
  },
  heat: {
    /** The heat at which the gun overheats and locks. */
    capacity: num(100, 10, 400, 10, ''),
    /** Heat added by each shot. */
    perShot: num(4, 0, 50, 0.5, ''),
    /** How fast heat falls once it starts cooling. */
    coolRate: num(30, 0, 200, 5, '/s'),
    /** The pause after the last shot before heat starts cooling. */
    coolDelayMs: num(400, 0, 2000, 50, 'ms'),
    /** How long an overheat locks the gun. The heat drains to zero over this time. */
    lockoutMs: num(1500, 0, 5000, 100, 'ms'),
  },
  armour: {
    /** Hits the mech can take. Losing the last one resets the room. */
    pips: num(3, 1, 10, 1, ''),
    /** How long the mech cannot be hit after a hit, counted from the hit. */
    hitInvulnMs: num(1000, 0, 3000, 50, 'ms'),
    /** How long the room waits after the last pip goes before it resets. */
    resetDelayMs: num(1000, 0, 5000, 100, 'ms'),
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
    /** The drawn width of the mech's body. */
    size: num(32, 8, 64, 1, 'px'),
    bodyColor: color('#5b6678'),
    edgeColor: color('#8794a8'),
    edgeWidth: num(2, 0, 6, 0.5, 'px'),
    /** The gun, drawn from the mech's centre toward the aim. Your bullets start at its tip. */
    barrelLength: num(24, 0, 48, 1, 'px'),
    barrelWidth: num(6, 1, 16, 1, 'px'),
    barrelColor: color('#a9b4c4'),
    /** How see-through the mech is during a dash or after a hit. 1 shows no change. */
    invulnerableAlpha: num(0.5, 0, 1, 0.05, ''),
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
    /** The heat bar, just above the dash bar: it fills as the gun heats up. */
    heatWidth: num(96, 8, 300, 2, 'px'),
    heatHeight: num(6, 2, 24, 1, 'px'),
    heatColor: color('#d0782f'),
    /** The heat bar's colour while an overheat locks the gun. */
    overheatColor: color('#8f3324'),
    /** The armour pips, a row of squares just above the heat bar. */
    pipSize: num(10, 4, 32, 1, 'px'),
    pipGap: num(4, 0, 16, 1, 'px'),
    pipColor: color('#9fb4cc'),
    /** The space between the rows of the HUD: pips, heat bar and dash bar. */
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
