import { describe, expect, it } from 'vitest';
import { tuning } from '../../src/config/tuning';
import { CUE_NAMES, CUES, CueReader } from '../../src/game/soundCues';
import { VoiceLimit } from '../../src/game/voiceLimit';
import { createTally } from '../../src/sim/tally';
import { makeWorld } from './worlds';

describe('the sound cues', () => {
  it('play nothing for what happened before the first look', () => {
    const tally = { ...createTally(), shots: 5, enemyHits: 3, kills: 1, partsLost: 1 };
    expect(new CueReader().read(tally)).toEqual([]);
  });

  it('play nothing for what had happened in a world before it was taken up', () => {
    const reader = new CueReader();
    reader.read(createTally());
    const resumed = { ...createTally(), kills: 40, dashes: 9 };
    expect(reader.read(resumed)).toEqual([]);
    resumed.kills += 1;
    expect(reader.read(resumed)).toEqual(['kill']);
  });

  it('play each kind of sound once for whatever it counted since the last look', () => {
    const reader = new CueReader();
    const tally = createTally();
    reader.read(tally);
    expect(reader.read(tally)).toEqual([]);
    tally.armShots.leftArm += 3;
    tally.kills += 1;
    tally.enemyHits += 2;
    expect([...reader.read(tally)].sort()).toEqual(['hit', 'kill', 'leftShot']);
    expect(reader.read(tally)).toEqual([]);
    tally.enemyVolleys += 1;
    tally.playerHits += 1;
    tally.armShots.rightArm += 1;
    expect([...reader.read(tally)].sort()).toEqual(['enemyShot', 'hurt', 'rightShot']);
    tally.pulses += 1;
    tally.partsLost += 1;
    tally.partsFitted += 1;
    expect([...reader.read(tally)].sort()).toEqual(['fit', 'partLost', 'pulse']);
    tally.doorSlams += 1;
    tally.doorKnocks += 1;
    tally.roomsCleared += 1;
    tally.repairs += 1;
    tally.liftRides += 1;
    expect([...reader.read(tally)].sort()).toEqual(['clear', 'knock', 'lift', 'lock', 'repair']);
  });

  it('each have a sound, with every number a sound needs', () => {
    const world = makeWorld(1, 0);
    world.player.build.rightArm = 'scattergun';
    // As with a core that takes arms there.
    Object.assign(world.player.build, { head: 'scattergun', back: 'autocannon' });
    // Only a slow arm is heard coming ready.
    const slow = makeWorld(1, 0);
    const rifle = 'charge-lance';
    Object.assign(slow.player.build, { leftArm: rifle, rightArm: rifle, head: rifle, back: rifle });
    for (const cue of CUE_NAMES) {
      const made = CUES[cue].sound(tuning, cue.endsWith('Ready') ? slow : world);
      expect(made, cue).not.toBeNull();
      expect(
        Object.keys(made!.look)
          .filter((key) => key !== 'wave')
          .sort(),
        cue,
      ).toEqual(['drop', 'hz', 'ms', 'noise', 'volume']);
    }
  });

  it("play each arm's shot from the weapon in it, and none from an empty arm", () => {
    const world = makeWorld(1, 0);
    const left = CUES.leftShot.sound(tuning, world);
    // The starting autocannon sounds as Phase 1's gun did.
    expect(left).toEqual({
      look: { wave: 'square', volume: 0.2, hz: 900, ms: 60, drop: 0.35, noise: 0.15 },
      wave: 'square',
    });
    expect(CUES.rightShot.sound(tuning, world)).toBeNull();
    world.player.build.rightArm = 'charge-lance';
    const lance = world.content.parts.get('charge-lance');
    if (lance?.slot !== 'arm') throw new Error('the rail rifle is not an arm');
    expect(CUES.rightShot.sound(tuning, world)?.look).toBe(lance.sound);
  });

  it('tick for near misses, more quietly than anything that hurts, and no more than about twelve a second', () => {
    const reader = new CueReader();
    const tally = createTally();
    reader.read(tally);
    tally.grazes += 4;
    expect(reader.read(tally)).toEqual(['graze']);
    const { look, gapMs } = CUES.graze.sound(tuning);
    expect(look.volume).toBeLessThan(tuning.hurtSound.volume / 2);
    expect(look.volume).toBeLessThan(tuning.enemyShotSound.volume);
    // One every step for a second, which is more than any fight could give.
    const limit = new VoiceLimit();
    let ticks = 0;
    for (let ms = 0; ms < 1000; ms += 1000 / 60) {
      if (limit.allow('graze', ms, look.ms, { ...tuning.sound, minGapMs: gapMs })) ticks += 1;
    }
    expect(ticks).toBeGreaterThan(5);
    expect(ticks).toBeLessThanOrEqual(13);
  });

  it('sound for a crate that is hit and one that breaks: duller and quieter than a kill, and rationed', () => {
    const reader = new CueReader();
    const tally = createTally();
    reader.read(tally);
    tally.crateHits += 5;
    expect(reader.read(tally)).toEqual(['crateHit']);
    tally.crateBreaks += 2;
    tally.crateHits += 1;
    expect([...reader.read(tally)].sort()).toEqual(['crateBreak', 'crateHit']);
    const hit = CUES.crateHit.sound(tuning);
    const broke = CUES.crateBreak.sound(tuning);
    expect(hit.look.volume).toBeLessThan(broke.look.volume);
    expect(broke.look.volume).toBeLessThan(tuning.killSound.volume);
    expect(hit.look.hz).toBeLessThan(tuning.hitSound.hz + 1);
    expect(hit.look.volume).toBeLessThan(tuning.hitSound.volume);
    expect([hit.gapMs, broke.gapMs]).toEqual([tuning.sound.crateGapMs, tuning.sound.crateGapMs]);
    // Every step for a second, as a spray of fire might: a handful of knocks at most.
    const limit = new VoiceLimit();
    let knocks = 0;
    for (let ms = 0; ms < 1000; ms += 1000 / 60) {
      if (limit.allow('crateHit', ms, hit.look.ms, { ...tuning.sound, minGapMs: hit.gapMs! }))
        knocks += 1;
    }
    expect(knocks).toBeLessThanOrEqual(7);
  });

  it('give every weapon a sound of its own', () => {
    const world = makeWorld(1, 0);
    const arms = [...world.content.parts.values()].filter(
      (part) => part.slot === 'arm' && !part.base,
    );
    expect(arms.length).toBeGreaterThanOrEqual(12);
    const heard = new Set(arms.map((arm) => JSON.stringify(arm.slot === 'arm' && arm.sound)));
    expect(heard.size).toBe(arms.length);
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
