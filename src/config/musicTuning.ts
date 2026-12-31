import { num, type SpecGroups } from './spec';

/**
 * The music's tuning (plan, Phase 6): its volume, each layer's level and
 * tone, when it is scheduled and how long its notes ring. tuning.ts takes
 * these in, so they show in the debug panel with the rest. The scales, tempos
 * and notes are content: see music.json.
 */
export const musicSpec = {
  music: {
    /** The music's own volume, under the master volume and the mute. */
    volume: num(0.18, 0, 1, 0.01, ''),
    /** How loud each layer is when it is up. */
    bassLevel: num(0.45, 0, 1, 0.05, ''),
    pulseLevel: num(0.75, 0, 1, 0.05, ''),
    highLevel: num(0.6, 0, 1, 0.05, ''),
    /** A layer joins or leaves over this many bars, starting on a bar line. */
    fadeBars: num(1, 0.25, 4, 0.25, 'bars'),
    /** How long it takes to fade as you come into a boss's room, before a cutscene shows the boss in. */
    hushMs: num(900, 50, 5000, 50, 'ms'),
    /** Notes are scheduled this far ahead on the audio clock. */
    lookAheadMs: num(250, 50, 1000, 10, 'ms'),
    /** If the page stalls longer than this, the notes it missed are skipped, and the music rejoins on the next beat. */
    lateMs: num(400, 100, 2000, 50, 'ms'),
    /** Each layer's low-pass filter: above this, its notes are muffled. */
    bassCutoff: num(320, 60, 2000, 10, 'Hz'),
    pulseCutoff: num(500, 60, 4000, 10, 'Hz'),
    highCutoff: num(900, 100, 4000, 10, 'Hz'),
    /** How long a pulse tick sounds. */
    pulseMs: num(90, 20, 400, 5, 'ms'),
    /** How much of its written length a note sounds: below 1 it is clipped short, above it rings on. */
    bassLegato: num(0.95, 0.2, 1.5, 0.05, '×'),
    highLegato: num(1, 0.2, 1.5, 0.05, '×'),
    /** The rise and fall of every note, so none clicks. */
    attackMs: num(12, 1, 200, 1, 'ms'),
    releaseMs: num(120, 5, 600, 5, 'ms'),
    /** The most nodes the music may have sounding at once. A note that would pass it is skipped. */
    maxNodes: num(24, 8, 64, 1, ''),
  },
} satisfies SpecGroups;
