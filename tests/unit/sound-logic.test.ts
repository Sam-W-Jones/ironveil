import { describe, expect, it } from 'vitest';
import { tuning } from '../../src/config/tuning';
import { CUE_NAMES, CUES, CueReader } from '../../src/game/soundCues';
import { VoiceLimit } from '../../src/game/voiceLimit';
import { createTally } from '../../src/sim/tally';

describe('the sound cues', () => {
  it('play nothing for what happened before the first look', () => {
    const tally = { shots: 5, enemyVolleys: 2, enemyHits: 3, kills: 1, playerHits: 1, pulses: 0 };
    expect(new CueReader().read(tally)).toEqual([]);
  });

  it('play each kind of sound once for whatever it counted since the last look', () => {
    const reader = new CueReader();
    const tally = createTally();
    reader.read(tally);
    expect(reader.read(tally)).toEqual([]);
    tally.shots += 3;
    tally.kills += 1;
    tally.enemyHits += 2;
    expect([...reader.read(tally)].sort()).toEqual(['hit', 'kill', 'shot']);
    expect(reader.read(tally)).toEqual([]);
    tally.enemyVolleys += 1;
    tally.playerHits += 1;
    expect([...reader.read(tally)].sort()).toEqual(['enemyShot', 'hurt']);
  });

  it('each have a sound group in tuning', () => {
    for (const cue of CUE_NAMES) {
      const look = tuning[CUES[cue].group];
      expect(Object.keys(look).sort(), cue).toEqual(['drop', 'hz', 'ms', 'noise', 'volume']);
    }
  });
});

describe('the voice limit', () => {
  const settings = { maxVoices: 2, minGapMs: 40 };

  it('skips a sound that comes sooner than minGapMs after the last of its kind', () => {
    const limit = new VoiceLimit();
    expect(limit.allow('shot', 0, 10, settings)).toBe(true);
    expect(limit.allow('shot', 39, 10, settings)).toBe(false);
    expect(limit.allow('shot', 40, 10, settings)).toBe(true);
    expect(limit.dropped).toBe(1);
  });

  it('skips a sound while maxVoices of its kind are still playing', () => {
    const limit = new VoiceLimit();
    expect(limit.allow('kill', 0, 500, settings)).toBe(true);
    expect(limit.allow('kill', 50, 500, settings)).toBe(true);
    expect(limit.allow('kill', 100, 500, settings)).toBe(false);
    // The first ends at 500, which frees its voice.
    expect(limit.allow('kill', 499, 500, settings)).toBe(false);
    expect(limit.allow('kill', 500, 500, settings)).toBe(true);
    expect(limit.dropped).toBe(2);
  });

  it('keeps each kind of sound apart', () => {
    const limit = new VoiceLimit();
    expect(limit.allow('shot', 0, 100, settings)).toBe(true);
    expect(limit.allow('hit', 0, 100, settings)).toBe(true);
    expect(limit.allow('kill', 1, 100, settings)).toBe(true);
    expect(limit.dropped).toBe(0);
  });

  it('holds fast fire to one sound per gap, however fast the gun', () => {
    const limit = new VoiceLimit();
    // A shot every 10 ms for a second, 60 ms long each.
    let played = 0;
    for (let now = 0; now < 1000; now += 10) {
      if (limit.allow('shot', now, 60, { maxVoices: 3, minGapMs: 40 })) played += 1;
    }
    expect(played).toBe(25);
    expect(limit.dropped).toBe(75);
  });
});
