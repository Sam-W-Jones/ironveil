import { describe, expect, it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import { loadBuiltInContent } from '../../src/data/content';
import { loadBuiltInMusic } from '../../src/data/musicContent';
import { LAYERS, STEPS_PER_BAR, type MusicDef } from '../../src/data/musicSchemas';
import { Conductor, type ConductorSettings, type Plan } from '../../src/game/musicConductor';
import type { Layers } from '../../src/game/musicRooms';
import { barSeconds, notesBetween, stepSeconds } from '../../src/game/musicScore';

const music = loadBuiltInMusic(loadBuiltInContent().sectors);
const yards = music.get('upper-yards')!;
const halls = music.get('middle-halls')!;
const settings: ConductorSettings = { aheadS: 0.25, lateS: 0.4, fadeBars: 1 };
const all: Layers = { bass: true, pulse: true, high: true };
const quiet: Layers = { bass: true, pulse: false, high: false };

/** Runs the conductor from frame to frame, as the game does, and gathers its plans. */
function drive(
  seconds: number,
  want: (t: number) => { music: MusicDef; layers: Layers },
  frame = 1 / 60,
  conductor = new Conductor(),
  from = 0,
) {
  const plans: { now: number; plan: Plan }[] = [];
  for (let now = from; now < from + seconds; now += frame) {
    plans.push({ now, plan: conductor.plan(now, want(now), settings) });
  }
  return { conductor, plans };
}

describe('the conductor', () => {
  const calm = () => ({ music: yards, layers: quiet });

  it('plans each note once, in time order, across frames, as one long window would', () => {
    const { plans } = drive(30, () => ({ music: yards, layers: all }));
    const notes = plans.flatMap(({ plan }) => plan.notes);
    const times = notes.map((note) => note.at);
    expect(times).toEqual([...times].sort((a, b) => a - b));
    const start = notes[0]!.at;
    // Only the notes of layers that are up: the fade starts with the first bar.
    const whole = LAYERS.flatMap((layer) =>
      notesBetween(yards, layer, 0, plans.at(-1)!.now + settings.aheadS - 0.05),
    );
    const planned = notes.filter((note) => note.at < plans.at(-1)!.now + settings.aheadS - 0.05);
    expect(planned.length).toBe(whole.length);
    expect(start).toBeGreaterThanOrEqual(0);
    // Planned ahead, but never more than the look-ahead past the clock.
    for (const { now, plan } of plans) {
      for (const note of plan.notes) expect(note.at).toBeLessThan(now + settings.aheadS + 1e-9);
    }
  });

  it('starts every layer change on a bar line, and fades over the bars asked for', () => {
    const bar = barSeconds(yards);
    const { plans, conductor } = drive(20, (t) => ({
      music: yards,
      layers: t < 5 ? quiet : t < 12 ? { ...quiet, pulse: true } : quiet,
    }));
    const changes = plans.flatMap(({ plan }) => plan.levels);
    expect(changes.map(({ layer, on }) => [layer, on])).toEqual([
      ['bass', true],
      ['pulse', true],
      ['pulse', false],
    ]);
    const first = changes[0]!.at;
    for (const change of changes) {
      expect((change.at - first) / bar).toBeCloseTo(Math.round((change.at - first) / bar), 6);
      expect(change.fadeS).toBeCloseTo(bar, 9);
    }
    // The pulse was asked for at 5 s: it comes at the next bar line, not before.
    expect(changes[1]!.at).toBeGreaterThanOrEqual(5);
    expect(changes[1]!.at).toBeLessThan(5 + bar + settings.aheadS);
    expect(conductor.layers()).toEqual(quiet);
  });

  it('plans no notes for a layer that is not up, and keeps a fading one a while', () => {
    const { plans } = drive(20, (t) => ({ music: yards, layers: t < 8 ? all : quiet }));
    const notes = plans.flatMap(({ plan }) => plan.notes);
    const off = plans.flatMap(({ plan }) => plan.levels).find((c) => c.layer === 'high' && !c.on)!;
    const late = notes.filter((note) => note.layer === 'high' && note.at > off.at + off.fadeS * 2);
    expect(late).toEqual([]);
    expect(notes.some((note) => note.layer === 'high')).toBe(true);
    expect(notes.some((note) => note.layer === 'bass' && note.at > off.at + off.fadeS * 2)).toBe(
      true,
    );
  });

  it('changes sector at a bar line of the old score, with the new tempo from there', () => {
    const { plans, conductor } = drive(30, (t) => ({ music: t < 10 ? yards : halls, layers: all }));
    const notes = plans.flatMap(({ plan }) => plan.notes);
    const first = notes[0]!.at;
    // The new score starts again at its bar 0, and the bass has a note on its first step.
    const restart = notes.filter((n) => n.layer === 'bass' && n.bar === 0 && n.time === 0);
    expect(restart).toHaveLength(2);
    const switchAt = restart[1]!.at;
    const bars = (switchAt - first) / barSeconds(yards);
    expect(bars).toBeCloseTo(Math.round(bars), 6);
    // The change came after the ask, within one bar and the look-ahead of it.
    expect(switchAt).toBeGreaterThanOrEqual(10);
    expect(switchAt).toBeLessThan(10 + barSeconds(yards) + settings.aheadS);
    // From there on the notes sit on the new tempo's steps; before, none are past the line.
    for (const note of notes) {
      if (note.at < switchAt - 1e-9) continue;
      const steps = (note.at - switchAt) / stepSeconds(halls);
      expect(Math.abs(steps - Math.round(steps))).toBeLessThan(1e-6);
    }
    expect(Math.max(...notes.filter((n) => n.at < switchAt - 1e-9).map((n) => n.at))).toBeLessThan(
      switchAt,
    );
    expect(conductor.sector()).toBe('middle-halls');
    // Bars go on counting over the change.
    expect(conductor.bar()).toBeGreaterThan(Math.floor(10 / barSeconds(yards)));
  });

  it('keeps the old score while a change waits for its bar line', () => {
    const conductor = new Conductor();
    conductor.plan(0, { music: yards, layers: quiet }, settings);
    expect(conductor.sector()).toBe('upper-yards');
    // A bar of the yards is 2.6 s: 1 s in, the next bar line is far off.
    conductor.plan(1, { music: halls, layers: quiet }, settings);
    expect(conductor.sector()).toBe('upper-yards');
    conductor.plan(2.5, { music: halls, layers: quiet }, settings);
    expect(conductor.sector()).toBe('middle-halls');
  });

  it('after a stall, gives up what it missed, with no burst, and rejoins on a step', () => {
    const conductor = new Conductor();
    const { plans } = drive(5, calm, 1 / 60, conductor);
    const before = plans.flatMap(({ plan }) => plan.notes).at(-1)!;
    // The page was away for 20 s of the audio clock.
    const resumed = conductor.plan(25, { music: yards, layers: quiet }, settings);
    expect(resumed.notes.length).toBeLessThanOrEqual(2);
    const step = stepSeconds(yards);
    const first = plans[0]!.plan.notes[0]!.at;
    for (const note of resumed.notes) {
      expect(note.at).toBeGreaterThanOrEqual(25 - 1e-9);
      const steps = (note.at - first) / step;
      expect(Math.abs(steps - Math.round(steps))).toBeLessThan(1e-6);
    }
    expect(before.at).toBeLessThan(6);
    // And it goes on as usual.
    const more = drive(3, calm, 1 / 60, conductor, 25.02).plans.flatMap(({ plan }) => plan.notes);
    expect(more.length).toBeGreaterThan(0);
  });

  it('plans little in a short stall too, never notes in the past by more than the limit', () => {
    const conductor = new Conductor();
    drive(2, calm, 1 / 60, conductor);
    const plan = conductor.plan(2.3, { music: yards, layers: quiet }, settings);
    for (const note of plan.notes) expect(note.at).toBeGreaterThan(2.3 - settings.lateS - 1e-9);
  });

  it('never has more than 24 nodes sounding with the shipped tuning, in any sector', () => {
    const look = defaultTuning().music;
    for (const def of music.values()) {
      const { plans } = drive(60, () => ({ music: def, layers: all }));
      const spans = plans.flatMap(({ plan }) =>
        plan.notes.map((note) => {
          const written =
            note.layer === 'pulse'
              ? look.pulseMs / 1000
              : note.length * (note.layer === 'bass' ? look.bassLegato : look.highLegato);
          return [note.at, note.at + written + 0.02] as const;
        }),
      );
      let peak = 0;
      for (const [at] of spans) {
        peak = Math.max(peak, spans.filter(([from, to]) => from <= at && at < to).length);
      }
      // Two nodes a note, and the 7 that are always there.
      expect(7 + peak * 2, def.id).toBeLessThanOrEqual(look.maxNodes);
    }
  });

  it('has bars of exactly STEPS_PER_BAR steps', () => {
    expect(barSeconds(yards)).toBeCloseTo((STEPS_PER_BAR * 60) / yards.bpm / 4, 12);
  });

  it('begins again from its first bar when it is told to, and plays no note twice', () => {
    const bar = barSeconds(yards);
    const { conductor } = drive(3.5 * bar, calm);
    conductor.restart();
    const from = 3.5 * bar;
    const { plans } = drive(2 * bar, calm, 1 / 60, conductor, from);
    const notes = plans.flatMap(({ plan }) => plan.notes);
    const first = notesBetween(yards, 'bass', 0, 2 * bar)[0]!;
    // It starts within the look-ahead, not where the bar line would have been.
    const offset = notes[0]!.at - first.time;
    expect(offset).toBeGreaterThan(from - 1e-6);
    expect(offset).toBeLessThan(from + 0.5);
    expect(notes[0]!.midi).toBe(first.midi);
  });
});
