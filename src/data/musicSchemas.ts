import * as z from 'zod';

/**
 * The shapes of the music (plan, Phase 6): one score for each sector, in
 * music.json. Each has a scale, a root and a tempo, and a short loop of bars
 * for each of three layers, so new music is new data and needs no new code.
 * musicContent.ts checks the file against the sectors.
 */

/** The three layers, in the order they join: the room decides how many play. */
export const LAYERS = ['bass', 'pulse', 'high'] as const;
export type Layer = (typeof LAYERS)[number];

/** Sixteenth notes in a bar: four beats of four. Every pattern is written on this grid. */
export const STEPS_PER_BAR = 16;

/**
 * One note: [step in the bar, scale degree, length in steps, loudness].
 * Degree 0 is the root; 7 is the root an octave up for a seven-note scale,
 * and below 0 goes under it.
 */
export const NoteSchema = z.tuple([
  z
    .int()
    .min(0)
    .max(STEPS_PER_BAR - 1),
  z.int().min(-14).max(14),
  z.int().min(1).max(STEPS_PER_BAR),
  z.number().min(0.05).max(1),
]);
export type Note = z.infer<typeof NoteSchema>;

/** A layer's loop: one array of notes for each bar, played in turn and round again. */
const LayerScoreSchema = z.strictObject({
  /** How many octaves above the root the layer sits. */
  octave: z.int().min(0).max(3),
  bars: z
    .array(
      z.array(NoteSchema).superRefine((notes, ctx) => {
        const steps = notes.map(([at]) => at);
        if (new Set(steps).size !== steps.length) {
          ctx.addIssue({ code: 'custom', message: 'two notes start on the same step' });
        }
        for (const [at, , length] of notes) {
          if (at + length > STEPS_PER_BAR) {
            ctx.addIssue({ code: 'custom', message: `the note on step ${at} runs past the bar` });
          }
        }
      }),
    )
    .min(1)
    .max(16),
});
export type LayerScore = z.infer<typeof LayerScoreSchema>;

/** The music of one sector. */
export const MusicDefSchema = z
  .strictObject({
    /** The sector it belongs to, by id. */
    id: z.string().min(1),
    /** The notes of the scale in semitones above the root: rising, from 0, inside one octave. */
    scale: z.array(z.int().min(0).max(11)).min(5).max(8),
    /** The root as a MIDI note: 36 is 65 Hz. Low, so the bass is under the effects. */
    root: z.int().min(28).max(48),
    bpm: z.number().min(50).max(160),
    layers: z.strictObject({
      bass: LayerScoreSchema,
      pulse: LayerScoreSchema,
      high: LayerScoreSchema,
    }),
  })
  .superRefine((music, ctx) => {
    const { scale } = music;
    if (scale[0] !== 0 || scale.some((step, i) => i > 0 && step <= scale[i - 1]!)) {
      ctx.addIssue({
        code: 'custom',
        path: ['scale'],
        message: 'must rise from 0, with no step repeated',
      });
    }
  });
export type MusicDef = z.infer<typeof MusicDefSchema>;

/** The MIDI note of a scale degree in one of a score's layers. */
export function degreeMidi(def: MusicDef, layer: Layer, degree: number): number {
  const size = def.scale.length;
  const octaves = Math.floor(degree / size);
  const within = def.scale[degree - octaves * size]!;
  return def.root + 12 * (def.layers[layer].octave + octaves) + within;
}
