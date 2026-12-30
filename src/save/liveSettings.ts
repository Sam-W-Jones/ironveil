import type { Tuning } from '../config/tuning';
import { applySettings } from './applySettings';
import type { Saves } from './saves';
import { SettingsSchema, type Settings } from './settings';

/** The settings in force: read from the record once, worked into the tuning, and kept again at each change. */
export class LiveSettings {
  private now: Settings;

  constructor(
    private readonly saves: Pick<Saves, 'settings' | 'keepSettings'>,
    private readonly tuning: Tuning,
    /** Told of each change once it is in the tuning, for what has to be drawn again. */
    private readonly changed: (change: Partial<Settings>) => void,
  ) {
    this.now = saves.settings(SettingsSchema);
    applySettings(this.now, tuning);
  }

  read(): Settings {
    return this.now;
  }

  /**
   * Reads them again, after another tab wrote the record. Only what differs
   * is worked in: that tab writes at every room, and what the address or the
   * debug panel has set here must outlast that.
   */
  reread(): void {
    const before: Readonly<Record<string, unknown>> = { ...this.now };
    this.now = this.saves.settings(SettingsSchema);
    const differs = ([name, value]: [string, unknown]): boolean =>
      JSON.stringify(value) !== JSON.stringify(before[name]);
    const change: Partial<Settings> = Object.fromEntries(Object.entries(this.now).filter(differs));
    if (Object.keys(change).length === 0) return;
    applySettings(change, this.tuning);
    this.changed(change);
  }

  /** Works them all in again, after the tuning has gone back to its defaults. */
  restore(): void {
    applySettings(this.now, this.tuning);
  }

  write(change: Partial<Settings>): void {
    this.now = { ...this.now, ...change };
    this.saves.keepSettings(change);
    applySettings(change, this.tuning);
    this.changed(change);
  }
}
