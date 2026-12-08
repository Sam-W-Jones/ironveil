/**
 * The limit that stops rapid fire piling up (plan, task 10): a sound is
 * skipped if one of its kind started less than minGapMs ago, or if
 * maxVoices of its kind are still sounding. Times are in ms on any one clock.
 */
export interface LimitSettings {
  readonly maxVoices: number;
  readonly minGapMs: number;
}

interface Kind {
  lastStart: number;
  /** When each sound of this kind still playing will end. */
  readonly ends: number[];
}

export class VoiceLimit {
  private readonly kinds = new Map<string, Kind>();
  /** Sounds skipped so far. */
  dropped = 0;

  /**
   * Whether a sound of `kind`, `lengthMs` long, may start at `now`. If it
   * may, it counts as playing from then on.
   */
  allow(kind: string, now: number, lengthMs: number, settings: LimitSettings): boolean {
    let voices = this.kinds.get(kind);
    if (!voices) {
      voices = { lastStart: -Infinity, ends: [] };
      this.kinds.set(kind, voices);
    }
    const { ends } = voices;
    for (let i = ends.length - 1; i >= 0; i--) if (ends[i] <= now) ends.splice(i, 1);
    if (now - voices.lastStart < settings.minGapMs || ends.length >= settings.maxVoices) {
      this.dropped += 1;
      return false;
    }
    voices.lastStart = now;
    ends.push(now + lengthMs);
    return true;
  }
}
