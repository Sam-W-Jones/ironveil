import { num, type SpecGroups } from './spec';

/**
 * The sound's tuning: the overall volume and limits, the drone, and each
 * synthesised sound. tuning.ts takes these in, so they show in the debug
 * panel with the rest.
 */

/**
 * One synthesised sound: a tone that slides in pitch, with some hiss mixed
 * in, fading out over its length. The game picks each one's waveform.
 */
export const sound = (volume: number, hz: number, ms: number, drop: number, noise: number) => ({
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

export const soundSpec = {
  sound: {
    /**
     * Everything you hear, drone included. Sound starts on your first key
     * press or click. Mute is a switch in the panel.
     */
    volume: num(0.5, 0, 1, 0.05, ''),
    /** The sounds of play alone, under the master volume: the settings menu's effects slider. */
    effects: num(1, 0, 1, 0.05, ''),
    /** The limit, so rapid fire never piles up: at most this many of one sound at once... */
    maxVoices: num(3, 1, 8, 1, ''),
    /** ...and none closer together than this. A sound past either limit is skipped. */
    minGapMs: num(40, 0, 200, 5, 'ms'),
    /** Near misses come thick and fast, so their ticks keep this far apart instead: about twelve a second at most. */
    grazeGapMs: num(80, 0, 500, 5, 'ms'),
    /** A crate being hit or broken: its two sounds keep this far apart, so a fusillade is a rattle and not a roar. */
    crateGapMs: num(150, 0, 1000, 10, 'ms'),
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
  /** An enemy's gun, each volley. Your arms' shots are in parts.json: each weapon has its own. */
  enemyShotSound: sound(0.1, 260, 120, 0.6, 0.1),
  /** A press that comes too soon for a slow arm, and is not kept for it: a dry click. */
  drySound: sound(0.2, 1900, 30, 0.5, 0.6),
  /** Your bullet hitting an enemy. */
  hitSound: sound(0.3, 160, 80, 0.5, 0.5),
  /** You taking a hit. */
  hurtSound: sound(0.5, 110, 300, 0.3, 0.6),
  /** A bullet just missing you: a tick, quieter than anything that asks something of you. */
  grazeSound: sound(0.07, 1900, 40, 0.7, 0.35),
  /** An enemy dying. */
  killSound: sound(0.4, 70, 450, 0.4, 0.7),
  /** Your back part's pulse going off. */
  pulseSound: sound(0.35, 520, 380, 0.2, 0.45),
  /** Your back part letting out its heat. */
  ventSound: sound(0.45, 140, 520, 0.4, 0.9),
  /** Your aegis going up, and a hit breaking it. */
  aegisSound: sound(0.3, 420, 340, 1.4, 0.05),
  aegisBreakSound: sound(0.4, 900, 320, 0.25, 0.5),
  /** An arm's volley fired again by itself. */
  echoSound: sound(0.12, 520, 140, 0.8, 0.1),
  /** Your back part slowing every enemy bullet: a long fall. */
  stillSound: sound(0.4, 300, 900, 0.25, 0.1),
  /** Heat burning a pip of your armour away. */
  burnSound: sound(0.35, 240, 260, 0.5, 0.85),
  /** Your painting gun marking an enemy: a short high tick. */
  markSound: sound(0.14, 1400, 110, 0.7, 0.05),
  /** Barrels grinding a bullet away: a scrape. */
  grindSound: sound(0.14, 1800, 70, 0.5, 0.85),
  /** A shield ramming an enemy: a low blow. */
  ramSound: sound(0.4, 140, 260, 0.3, 0.4),
  /** You dashing. */
  dashSound: sound(0.16, 200, 160, 0.5, 0.95),
  /**
   * The thrusters in your legs, for as long as they burn: hiss, muffled above
   * restHz at rest and fullHz at full push. It never stops, so at full push it
   * stays under an enemy's shot, and in a dash under a hit you take.
   */
  rushSound: {
    volume: num(0.14, 0, 1, 0.01, ''),
    /** How loud a dash makes it, as a multiple of full push. */
    dash: num(2.4, 1, 6, 0.1, '×'),
    restHz: num(120, 20, 2000, 10, 'Hz'),
    fullHz: num(520, 20, 4000, 10, 'Hz'),
  },
  /** The tracks of legs that crawl, for as long as they run: how many links a second come down at full speed, the pitch each rings at, and the engine under it. */
  trackSound: {
    volume: num(0.2, 0, 1, 0.01, ''),
    linksHz: num(15, 1, 60, 1, 'Hz'),
    hz: num(900, 100, 4000, 10, 'Hz'),
    rumbleHz: num(46, 20, 200, 1, 'Hz'),
  },
  /** The feet of four legs coming down, heard once a stride, and of six, which are heavier. */
  stepSound: sound(0.1, 80, 130, 0.5, 0.5),
  heavyStepSound: sound(0.24, 50, 230, 0.45, 0.6),
  /** An enemy's plate stopping your bullet: a clank, so you hear that it did nothing. */
  plateSound: sound(0.25, 980, 90, 0.8, 0.2),
  /** An enemy beginning to warn you of what it is about to do. */
  warningSound: sound(0.14, 620, 160, 1.3, 0),
  /** An enemy setting off on a charge. */
  chargeSound: sound(0.35, 80, 480, 1.5, 0.6),
  /** Your core striking a blow, as when it overheats. */
  blastSound: sound(0.45, 180, 420, 0.3, 0.7),
  /** A small ring from your core or legs: a core cooled right down, a dash given back, a pip mended, a track grinding. */
  ringSound: sound(0.18, 640, 200, 1.4, 0.1),
  /** A spray thrown from the mech: a plate, or heat out of a dash. */
  spraySound: sound(0.25, 420, 180, 0.5, 0.5),
  /** A shell landing, or a boss's stamp. */
  landingSound: sound(0.4, 60, 420, 0.4, 0.8),
  /** An enemy calling in others. */
  summonSound: sound(0.25, 300, 420, 0.7, 0.1),
  /** A boss changing how it fights. */
  phaseSound: sound(0.5, 70, 900, 0.6, 0.5),
  /** A hit taking one of your parts offline, on top of the hit's own sound. */
  partLostSound: sound(0.3, 640, 420, 0.15, 0.3),
  /** A part at the refit screen as it finishes sliding on. */
  fitSound: sound(0.45, 180, 140, 0.5, 0.5),
  /** A room's doors slamming shut on you as you come in: a heavy thud, then the bars meeting. It ends well before a boss's entrance. */
  lockSound: sound(0.55, 60, 420, 0.35, 0.5),
  /** A push at a locked door: a dull knock. */
  knockSound: sound(0.28, 80, 130, 0.55, 0.45),
  /** A shot that hurts a crate: dull and quiet, as it is the commonest thing in a fight. */
  crateHitSound: sound(0.1, 150, 90, 0.6, 0.6),
  /** A crate breaking. Louder than a hit, quieter than a kill. */
  crateBreakSound: sound(0.22, 110, 260, 0.4, 0.85),
  /** The doors opening again once the fight is won: it slides up in pitch, unlike the rest. */
  clearSound: sound(0.3, 220, 500, 1.5, 0.05),
  /** A salvage bay's bench repairing you. */
  repairSound: sound(0.3, 330, 600, 1.35, 0.2),
  /** The lift taking you down. */
  liftSound: sound(0.4, 120, 900, 0.4, 0.4),
} satisfies SpecGroups;
