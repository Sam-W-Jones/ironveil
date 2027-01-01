import { describe, expect, it } from 'vitest';
import { defaultTuning, tuningSpec } from '../../src/config/tuning';
import { LaunchAudio } from '../../src/launch/launchAudio';
import { scoreOf, type Note, type Score } from '../../src/launch/score';
import { cuesOf, type Cues } from '../../src/launch/timeline';
import { clang, held } from '../../src/launch/writing';
import { FakeContext, type Made } from './fakeAudio';
import { faultsIn, tonesOf } from './launchBans';
import { nodesAlive, reaches, type Cost } from './launchCost';

const tuning = defaultTuning();
const { min, max, value } = tuningSpec.launch.beatMs;
/** The beat as it is, a little faster and slower, as a lighter or a heavier mech may have it, and at both ends. */
const BEATS = [min, value * 0.9, value * 0.96, value, value * 1.06, value * 1.15, max];
/** The words may be short or long, which only the shots under them follow. */
const WORDS = [0, 5000, 12100];
/** No ring dark, and each that lights before the breath. */
const DARK = Array.from({ length: cuesOf(0, tuning.launch).rings.length }, (_, i) => i - 1);

const cuesAt = (beatMs: number, words = 5000): Cues => cuesOf(words, { ...tuning.launch, beatMs });
const start = cuesAt(value);

describe("the launch's music", () => {
  /** Every way the piece may have to be written. */
  const all = BEATS.flatMap((beat) =>
    WORDS.flatMap((words) =>
      DARK.map((dark) => {
        const cues = cuesAt(beat, words);
        const name = `beat ${beat.toFixed(0)}, words ${words}, dark ${dark}`;
        return { cues, dark, name, score: scoreOf(cues, tuning, dark) };
      }),
    ),
  );
  const each = (check: (score: Score, cues: Cues, dark: number) => string | null): void =>
    expect(
      all
        .flatMap(({ score, cues, dark, name }) => {
          const wrong = check(score, cues, dark);
          return wrong ? [`${name}: ${wrong}`] : [];
        })
        // One fault is mostly there in all of them: a few are enough to see what it is.
        .slice(0, 5),
    ).toEqual([]);

  /** Notes in order, each a real one, none of which begins at `end` or later. */
  const wrongIn = (notes: Score['notes'], end: number): string | null => {
    if (notes.length === 0) return 'no notes';
    let last = 0;
    for (const note of notes) {
      const said = `${note.voice} at ${note.at}`;
      if (!Number.isFinite(note.at) || note.at < last) return `${said} is out of order`;
      if (note.at >= end) return `${said} begins after the end`;
      if (!(note.vel > 0 && note.vel <= 1)) return `${said} is ${note.vel} hard`;
      if (!(note.ms > 0)) return `${said} lasts ${note.ms}`;
      last = note.at;
    }
    return null;
  };

  it('has notes, in order, each a real one, before the blow of the landing', () => {
    // That is a beat after the last picture.
    each(({ notes }, { end, beat }) => wrongIn(notes, end + beat - 1));
  });

  it('is held into that blow, which strikes one stroke: low, with nothing over it, and long', () => {
    each(({ notes, last, chokes }, { end, beat }) => {
      const wrong = wrongIn(last, beat * 4);
      if (wrong) return wrong;
      const shut = chokes.at(-1)!;
      if (shut.at > end + beat * 0.6 || shut.at + shut.ms < end + beat * 2)
        return 'nothing is taken away before it';
      // It may come a little late: something of the fall is still there to be cut off.
      const blow = end + beat;
      const held = notes.filter(({ at, ms }) => at < end && at + ms > blow + beat);
      if (held.length < 2) return 'nothing is held into the blow';
      const [stroke, after] = [0, 1].map((i) => last.filter(({ at }) => at > 0 === (i === 1)));
      const pitches = stroke!.flatMap(tonesOf).map(({ pitch }) => pitch);
      if (Math.min(...pitches) > 26 || Math.max(...pitches) > 57) return 'it is not low';
      if (pitches.some((pitch) => ![2, 9].includes(pitch % 12))) return 'it is not bare';
      if (after!.some(({ vel }) => vel > 0.25)) return 'something else is struck after it';
      const rings = Math.max(...last.map(({ at, ms }) => at + ms));
      return rings > beat * 6 && rings < beat * 12 ? null : `it rings for ${rings}`;
    });
  });

  it('sinks as the planet comes up, and calls as the ground does', () => {
    each(({ notes }, { tip, burn, cloud, clear, end, beat }) => {
      const lines = notes.flatMap((note) =>
        note.voice === 'own' && note.line ? [{ ...note, line: note.line }] : [],
      );
      if (lines.map(({ at }) => at).join() !== [tip, clear].join()) return 'other lines than those';
      const [sinks, calls] = lines.map(({ line }) => line.map(([, pitch]) => pitch));
      if (sinks!.some((pitch, i) => i > 0 && pitch >= sinks![i - 1]!)) return 'it does not sink';
      if (lines[0]!.at + lines[0]!.ms > cloud + 1 || lines[0]!.line.at(-1)![0] < burn - tip - 1)
        return 'it does not sink through the burning air';
      // D, A, and E flat over the first D: it does not settle, and is held until it is cut off.
      if (calls!.join() !== '74,69,75') return `it calls ${calls!.join()}`;
      return lines[1]!.at + lines[1]!.ms > end + beat ? null : 'the call lets go';
    });
  });

  it('leaves next to nothing but the wind in the cloud', () => {
    each(({ notes, chokes }, { cloud, clear }) => {
      const shut = chokes.find(({ at }) => at === cloud);
      if (!shut || Math.abs(shut.ms - (clear - cloud)) > 1 || (shut.left ?? 0) > 0.2)
        return 'the cloud is not shut';
      const over = notes.filter(({ at, ms }) => at < clear - 1 && at + ms > cloud + 1);
      return over.length <= 1 ? null : `${over.length} voices in the cloud`;
    });
  });

  it('is silent in the held breath: nothing begins in it, and nothing from before comes back after it', () => {
    each(({ notes, chokes }, { hush, fire }) => {
      if (!chokes.some(({ at, ms, left = 0 }) => at === hush && ms === fire - hush && left === 0))
        return 'the breath is not shut';
      const inside = notes.find(({ at }) => at > hush - 1 && at < fire - 1);
      if (inside) return `a ${inside.voice} begins in the breath, at ${inside.at}`;
      const over = notes.find((note) => note.at < hush && note.at + note.ms > fire + 1);
      return over ? `the ${over.voice} at ${over.at} lasts past the breath` : null;
    });
  });

  it('leaves a hole where a ring stays dark: nothing begins in it, and the rest is turned down', () => {
    each(({ notes, chokes }, { rings }, dark) => {
      if (dark < 0 || dark >= rings.length - 1) return null;
      const [from, to] = [rings[dark]!, rings[dark + 1]!];
      const inside = notes.find(({ at }) => at >= from - 0.5 && at < to - 0.5);
      if (inside) return `a ${inside.voice} begins in it, at ${inside.at}`;
      return chokes.some(
        ({ at, ms, left }) => at === from && ms === to - from && left === tuning.launchMusic.hole,
      )
        ? null
        : 'it is not turned down';
    });
  });

  it('is nothing like a fanfare, a jingle or an old game', () => {
    each(({ notes }, cues) => faultsIn(notes, cues)[0] ?? null);
    each(({ last }, cues) => faultsIn(last, cues)[0] ?? null);
  });

  it('keeps the beat the picture is cut on, or else falls on something that is seen', () => {
    const BEATEN = ['kick', 'snare', 'pulse', 'bass', 'brass'];
    each(({ notes }, cues) => {
      const seen = [cues.eyes, cues.hand, cues.vent];
      const off = notes.find(({ voice, at }) => {
        // The rings go by halves, thirds, quarters, sixths and eighths of a beat: all are 24ths.
        const steps = (at / cues.beat) * 24;
        const on = Math.abs(steps - Math.round(steps)) < 0.02;
        return BEATEN.includes(voice) && !on && !seen.some((cue) => Math.abs(cue - at) < 1);
      });
      return off ? `the ${off.voice} at ${off.at} is on no beat` : null;
    });
  });

  it('is in the hand of the picture: something of its own on the shot, and on each thing of the fall', () => {
    const { notes } = scoreOf(start, tuning);
    for (const moment of [start.fire, start.tip, start.burn, start.clear, start.brake]) {
      expect(notes.some(({ at }) => Math.abs(at - moment) < 1)).toBe(true);
    }
  });

  it('can be played, with no more nodes at once than half as many again as the first piece had', () => {
    // The first piece had 109 at its worst, among the last rings, and 156 with the effects.
    const cost = (dark: number, only: 'music' | 'all'): Cost => costOf(start, dark, only);
    for (const dark of [-1, 1, 3]) {
      const music = cost(dark, 'music');
      expect(music.most, JSON.stringify(music)).toBeLessThanOrEqual(163);
      const both = cost(dark, 'all');
      expect(both.most, JSON.stringify(both)).toBeLessThanOrEqual(234);
    }
  });
});

/** Plays a whole launch into a context that only counts. */
function costOf(cues: Cues, dark: number, only: 'music' | 'all'): Cost {
  const context = new FakeContext();
  const now = { ...tuning, launchMusic: { ...tuning.launchMusic } };
  const out = context.createGain();
  const effects = context.createGain();
  const bench = { context, out: effects, score: out, noise: context.createBuffer(1, 80, 80) };
  const plan = { quirk: dark < 0 ? null : 'ring-out', look: { ring: dark } };
  const audio = new LaunchAudio(
    () => bench as never,
    () => now,
    plan as never,
    cues,
  );
  // First the desk alone, then all the rest at once.
  audio.update(-1e6);
  const desk = context.nodes.length;
  now.launchMusic.aheadMs = 1e9;
  audio.update(0);
  const score = out.made as Made;
  const asked = (made: Made): boolean => only === 'all' || reaches(made, score);
  const standing = context.nodes.slice(0, desk).filter(asked).length;
  return nodesAlive(context.nodes.filter(asked), standing, tuning.launchMusic.aheadMs / 1000);
}

describe('the bans', () => {
  const { beat, rings, fire, tip: open, burn: dive } = start;
  const make = (): void => undefined;
  const bass = (at: number, pitch: number, beats = 2): Note =>
    held('bass', at, beats * beat, 0.8, { pitch, open: 0.5 });
  const lead = (at: number, line: readonly (readonly [number, number])[]): Note =>
    held('own', at, (line.at(-1)![0] + 1) * beat, 0.8, {
      line: line.map(([after, pitch]) => [after * beat, pitch] as const),
      ...{ pitches: line.map(([, pitch]) => pitch), make },
    });
  const faults = (...notes: Note[]) =>
    faultsIn(
      [...notes].sort((a, b) => a.at - b.at),
      start,
    ).join('; ');

  it('catch what the first piece did', () => {
    const chord = (at: number, pitches: number[]): Note =>
      held('brass', at, beat * 2, 0.8, { pitches, open: 0.5 });
    expect(faults(chord(open, [38, 50, 57, 62, 66]))).toContain('major third');
    const lift = [chord(fire, [34, 58, 65]), chord(fire + beat * 2, [36, 60, 67])];
    expect(faults(...lift, chord(open, [38, 57, 62]))).toContain('fanfare');
    const run = [50, 57, 53, 57, 62, 65].map((pitch, i) =>
      held('pulse', rings[i]!, 100, 0.6, { pitch, open: 0.5 }),
    );
    expect(faults(...run)).toContain('climbs');
    expect(faults(held('pulse', rings[0]!, 100, 0.6, { pitch: 74, open: 0.5 }))).toContain(
      'plucked',
    );
    expect(faults(clang(open, 0.2, 86))).toContain('bell');
    expect(faults(lead(open - beat / 2, [[0, 69], [0.5, 74]]))).toContain('pick-up'); // prettier-ignore
    expect(faults(lead(open, [[0, 74], [1.25, 74], [1.5, 76], [2, 77]]))).toBe(''); // prettier-ignore
    expect(faults(lead(open, [[0, 74], [0.75, 76], [1, 77]]))).toContain('skipping'); // prettier-ignore
    expect(faults(lead(open, [[0, 74], [1, 72], [2, 74], [3, 69], [3.5, 67]]))).toContain('a tune of 5'); // prettier-ignore
    expect(faults(lead(open, [[0, 86]]))).toContain('above A5');
    expect(faults(bass(fire, 35), bass(open, 40), bass(dive, 37))).toContain('leaves D');
  });

  it('let the dark through', () => {
    const wall = held('brass', open, beat * 4, 1, { pitches: [38, 45, 50, 63], open: 0.8 });
    const call = lead(open + beat, [[0, 69], [1, 70], [2, 67]]); // prettier-ignore
    const answers = rings.slice(0, -1).map((at, i) => clang(at, 0.5, i % 2 ? 38 : 39));
    expect(faults(bass(fire, 26), bass(fire + beat * 2, 27), wall, call, ...answers)).toBe('');
  });
});
