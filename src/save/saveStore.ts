import { emptySave, SaveSchema, type Save } from './record';

/** Where the record is kept: the browser's own storage, or a stand-in for tests. */
export type Shelf = Pick<Storage, 'getItem' | 'setItem'>;

export const SAVE_KEY = 'ironveil.save';
/** A record that could not be read is moved here, never deleted. */
const SPOILT_KEY = 'ironveil.save.unread';

/**
 * Reads and writes the record. A browser may refuse storage altogether, as
 * some private windows do, or be out of room: the game then plays on and
 * remembers nothing, and `works` says so.
 */
export class SaveStore {
  readonly save: Save;
  /** Whether the last read or write was allowed. */
  works = true;

  constructor(private readonly shelf: () => Shelf) {
    this.save = this.read();
  }

  /** Reads the record again, after another tab wrote it. All that this one adds later goes on top. */
  reread(): void {
    Object.assign(this.save, this.read());
  }

  write(): void {
    this.reach((shelf) => shelf.setItem(SAVE_KEY, JSON.stringify(this.save)));
  }

  private read(): Save {
    const text = this.reach((shelf) => shelf.getItem(SAVE_KEY)) ?? null;
    if (text === null) return emptySave();
    try {
      return SaveSchema.parse(JSON.parse(text));
    } catch {
      this.reach((shelf) => shelf.setItem(SPOILT_KEY, text));
      return emptySave();
    }
  }

  private reach<T>(use: (shelf: Shelf) => T): T | undefined {
    try {
      const got = use(this.shelf());
      this.works = true;
      return got;
    } catch {
      this.works = false;
      return undefined;
    }
  }
}
