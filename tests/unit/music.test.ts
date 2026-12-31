import { describe, expect, it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import { loadBuiltInContent } from '../../src/data/content';
import { HIGHEST_MIDI, loadBuiltInMusic, parseMusic } from '../../src/data/musicContent';
import { LAYERS, type MusicDef } from '../../src/data/musicSchemas';
import musicFile from '../../src/data/music.json';
import { layersFor, wantOf, type Layers } from '../../src/game/musicRooms';
import { barSeconds, midiHz, notesBetween, stepSeconds } from '../../src/game/musicScore';
import { createWorld } from '../../src/sim/world';

const content = loadBuiltInContent();
const music = loadBuiltInMusic(content.sectors);
const fresh = () => structuredClone(musicFile) as unknown as MusicDef[];
const yards = music.get('upper-yards')!;
const halls = music.get('middle-halls')!;
const all: Layers = { bass: true, pulse: true, high: true };
const quiet: Layers = { bass: true, pulse: false, high: false };

describe('the music data', () => {
  it('has a score for every sector, and every note is low and inside its bar', () => {
    expect([...music.keys()]).toEqual(content.sectors.map((sector) => sector.id));
    expect(() => parseMusic(musicFile, content.sectors)).not.toThrow();
  });

  it('rejects a sector with no music, and music for no sector', () => {
    expect(() => parseMusic(fresh().slice(1), content.sectors)).toThrow(/no music/);
    const extra = fresh();
    extra.push({ ...extra[0]!, id: 'nowhere' });
    expect(() => parseMusic(extra, content.sectors)).toThrow(/not a sector/);
    const twice = [...fresh(), fresh()[0]!];
    expect(() => parseMusic(twice, content.sectors)).toThrow(/used twice/);
  });

  it('rejects a bad scale, a note past its bar, two notes on a step and a bright note', () => {
    const edit = (change: (def: MusicDef) => void, message: RegExp) => {
      const bad = fresh();
      change(bad[0]!);
      expect(() => parseMusic(bad, content.sectors)).toThrow(message);
    };
    edit((def) => (def.scale = [0, 2, 2, 5, 7]), /rise from 0/);
    edit((def) => (def.scale = [1, 2, 3, 5, 7]), /rise from 0/);
    edit((def) => def.layers.bass.bars[0]!.push([14, 0, 4, 0.5]), /runs past the bar/);
    edit((def) => def.layers.bass.bars[0]!.push([0, 1, 1, 0.5]), /same step/);
    edit((def) => (def.layers.high.octave = 3), /above MIDI/);
    edit((def) => (def.bpm = 400), /music.json is invalid/);
    edit((def) => (def.layers.pulse.bars = []), /music.json is invalid/);
  });

  it('keeps every layer of every sector under the highest note', () => {
    for (const def of music.values()) {
      for (const layer of LAYERS) {
        const length = def.layers[layer].bars.length;
        const notes = notesBetween(def, layer, 0, barSeconds(def) * length);
        expect(notes.length).toBeGreaterThan(0);
        expect(Math.max(...notes.map((note) => note.midi))).toBeLessThanOrEqual(HIGHEST_MIDI);
      }
    }
  });
});

describe('notes in a window', () => {
  it('start on the steps the data names, at the pitch of their scale degree', () => {
    const step = stepSeconds(yards);
    const pulse = notesBetween(yards, 'pulse', 0, barSeconds(yards));
    expect(pulse.map((note) => Math.round(note.time / step))).toEqual([0, 4, 8, 12, 14]);
    expect(pulse.map((note) => note.vel)).toEqual([0.9, 0.5, 0.7, 0.5, 0.3]);
    // The root is MIDI 38, the pulse an octave up: D3.
    expect(pulse[0]!.midi).toBe(50);
    expect(pulse[0]!.hz).toBeCloseTo(146.83, 1);
    // Degree 4 of D aeolian is A.
    expect(pulse[4]!.midi).toBe(57);
    const bass = notesBetween(yards, 'bass', 0, barSeconds(yards));
    expect(bass.map((note) => note.length / step)).toEqual([7, 4, 3]);
    expect(bass.map((note) => note.midi)).toEqual([38, 38, 41]);
  });

  it('wrap the scale by octaves, up and down', () => {
    expect(midiHz(69)).toBe(440);
    const def: MusicDef = structuredClone(yards);
    def.layers.bass.bars = [
      [
        [0, 7, 1, 1],
        [2, -1, 1, 1],
        [4, 8, 1, 1],
        [6, -7, 1, 1],
      ],
    ];
    const bass = notesBetween(def, 'bass', 0, barSeconds(def));
    expect(bass.map((note) => note.midi)).toEqual([50, 36, 52, 26]);
  });

  it('follow the bars in turn and round again', () => {
    const bars = yards.layers.bass.bars.length;
    const len = barSeconds(yards);
    const first = notesBetween(yards, 'bass', 0, len);
    const again = notesBetween(yards, 'bass', len * bars, len * (bars + 1));
    expect(again.map((n) => [n.midi, n.vel])).toEqual(first.map((n) => [n.midi, n.vel]));
    const second = notesBetween(yards, 'bass', len, len * 2);
    expect(second.map((n) => n.midi)).not.toEqual(first.map((n) => n.midi));
  });

  it('join with no gap and no double note, however a stretch is cut', () => {
    for (const def of music.values()) {
      for (const layer of LAYERS) {
        const whole = notesBetween(def, layer, 0, 60);
        const cuts = [0, 0.011, 0.5, 0.5, 3.141, 3.2, 17, 17 + 1e-12, 40.123456789, 60];
        const parts = cuts.slice(1).flatMap((to, i) => notesBetween(def, layer, cuts[i]!, to));
        expect(parts.map((n) => n.time)).toEqual(whole.map((n) => n.time));
        expect(parts.map((n) => n.midi)).toEqual(whole.map((n) => n.midi));
      }
    }
  });

  it('count a time a float short of a step as that step, once', () => {
    const step = stepSeconds(yards);
    const at = step * 12;
    const before = notesBetween(yards, 'pulse', 0, at - 1e-12);
    const after = notesBetween(yards, 'pulse', at - 1e-12, 2 * barSeconds(yards));
    expect(before.some((n) => n.time >= at)).toBe(false);
    expect([...before, ...after].filter((n) => Math.abs(n.time - at) < 1e-9)).toHaveLength(1);
  });
});

describe('which layers a room calls for', () => {
  const facts = (kind: string | null, phase: string | null, ended = false, foes = 0) =>
    layersFor({
      kind,
      phase,
      ended,
      // A room's doors are locked from the step you come into a fight until it is won.
      locked: phase === 'arriving' || phase === 'fighting',
      foes,
    } as Parameters<typeof layersFor>[0]);

  it('is one when it is quiet: the start, a salvage bay and a cleared room', () => {
    expect(facts('start', 'quiet')).toEqual(quiet);
    expect(facts('bay', 'quiet')).toEqual(quiet);
    expect(facts('fight', 'cleared')).toEqual(quiet);
    expect(facts('elite', 'cleared')).toEqual(quiet);
    expect(facts('boss', 'cleared')).toEqual(quiet);
    expect(facts('fight', 'arriving')).toEqual(quiet);
  });

  it('is two in a fight, and all three for a boss', () => {
    const two = { bass: true, pulse: true, high: false };
    expect(facts('fight', 'fighting')).toEqual(two);
    expect(facts('elite', 'fighting')).toEqual(two);
    expect(facts('boss', 'arriving')).toEqual(two);
    expect(facts('boss', 'fighting')).toEqual(all);
  });

  it('is none once the run has ended, whatever the room was doing', () => {
    const none = { bass: false, pulse: false, high: false };
    expect(facts('boss', 'fighting', true)).toEqual(none);
    expect(facts('start', 'quiet', true)).toEqual(none);
  });

  it('goes by the enemies in the sandbox, which has no rooms', () => {
    expect(facts(null, null, false, 0)).toEqual(quiet);
    expect(facts(null, null, false, 3)).toEqual({ bass: true, pulse: true, high: false });
  });

  it('reads the sector and the room off the world', () => {
    const world = createWorld({
      seed: 3,
      tuning: defaultTuning(),
      content: loadBuiltInContent(),
      mode: 'run',
    });
    const run = world.run!;
    expect(wantOf(world, music)).toEqual({ music: yards, layers: quiet });
    run.phase = 'fighting';
    expect(wantOf(world, music)!.layers.pulse).toBe(true);
    // At the title there is no fight, whatever the last one left behind.
    expect(wantOf(world, music, true)).toEqual({ music: yards, layers: quiet });
    run.sector = 1;
    expect(wantOf(world, music)!.music).toBe(halls);
    run.ended = 'lost';
    expect(wantOf(world, music)!.layers).toEqual({ bass: false, pulse: false, high: false });
  });
});
