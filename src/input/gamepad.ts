import type { Tuning } from '../config/tuning';
import type { Point } from '../data/schemas';

/**
 * A controller, read once a frame (plan, Phase 6). Browsers give one no
 * events, so what was pressed is worked out from how it was a frame ago.
 * The buttons are numbered by the standard layout every browser maps known
 * controllers to.
 */

/** The parts of the browser's Gamepad that are used. */
export interface PadLike {
  readonly axes: readonly number[];
  readonly buttons: readonly { readonly pressed: boolean; readonly value: number }[];
  readonly mapping: string;
  readonly connected: boolean;
  readonly index: number;
}

/** What each button does, by its number in the standard layout. In play, then in menus and the refit bay. */
const BUTTON = {
  south: 0,
  east: 1,
  west: 2,
  north: 3,
  leftBumper: 4,
  rightBumper: 5,
  leftTrigger: 6,
  rightTrigger: 7,
  select: 8,
  start: 9,
  up: 12,
  down: 13,
  left: 14,
  right: 15,
} as const;
export type PadButton = keyof typeof BUTTON;
const BUTTONS = Object.keys(BUTTON) as PadButton[];

/** What the buttons are called in prompts, by the names most controllers print on them. */
export const PAD_NAMES: Readonly<Record<PadButton, string>> = {
  south: 'A',
  east: 'B',
  west: 'X',
  north: 'Y',
  leftBumper: 'LB',
  rightBumper: 'RB',
  leftTrigger: 'LT',
  rightTrigger: 'RT',
  select: 'View',
  start: 'Menu',
  up: 'Up',
  down: 'Down',
  left: 'Left',
  right: 'Right',
};

/** A stick, with its dead zone taken out: its direction and how far it is pushed, 0 to 1. */
export interface Stick {
  readonly x: number;
  readonly y: number;
}

/** One frame of a controller. */
export interface PadFrame {
  readonly left: Stick;
  readonly right: Stick;
  readonly firing: boolean;
  /** Whether the dash buttons are held now: the same two that press it. */
  readonly dashing?: boolean;
  /** The buttons that went down since the last frame. */
  readonly pressed: ReadonlySet<PadButton>;
  /** Whether anything on it is being touched. */
  readonly active: boolean;
  /** One step through a menu, from the left stick or the cross, repeating while it is held. */
  readonly step: { readonly x: -1 | 0 | 1; readonly y: -1 | 0 | 1 };
}

/** Takes out the dead zone, so the first push past it is a slow walk and not a jump. */
export function stickOf(x: number, y: number, { deadZone, fullAt }: Tuning['pad']): Stick {
  const length = Math.hypot(x, y);
  if (!(length > deadZone)) return { x: 0, y: 0 };
  const share = Math.min(1, (length - deadZone) / Math.max(0.01, fullAt - deadZone));
  return { x: (x / length) * share, y: (y / length) * share };
}

/** How far a stick must go to count as someone reaching for that controller: well past where a worn one rests. */
const REACHED = 0.5;

/**
 * Picks the controller to listen to: the last one, until another is newly
 * touched. One with something lying on its trigger is touched all the time,
 * and would else never give way. Only ones the browser knows the layout of
 * count. On others the buttons would be anyone's guess, and a trigger may
 * lie on a stick's axis and never rest.
 */
export class PadPicker {
  private last: number | null = null;
  /** What was held on each at the last look. */
  private held: ReadonlyMap<number, ReadonlySet<string>> = new Map();

  /** Whether the one listened to has gone since: pulled out, or out of power. */
  hasLost(pads: readonly (PadLike | null)[]): boolean {
    const { last } = this;
    return last !== null && !pads.some((pad) => pad?.connected && pad.index === last);
  }

  pick<T extends PadLike>(pads: readonly (T | null)[], tuning: Tuning['pad']): T | null {
    const known = pads.filter((pad): pad is T => !!pad?.connected && pad.mapping === 'standard');
    const own = known.find(({ index }) => index === this.last) ?? known[0] ?? null;
    const held = new Map(known.map((pad) => [pad.index, heldOn(pad, tuning)] as const));
    // A new press counts also while something else on the same one is held.
    const fresh = known.filter(({ index }) =>
      [...(held.get(index) ?? [])].some((it) => !this.held.get(index)?.has(it)),
    );
    this.held = held;
    const picked = own && fresh.includes(own) ? own : (fresh[0] ?? own);
    this.last = picked?.index ?? null;
    return picked;
  }
}

/** What is held on a controller: its buttons by number, and its sticks. */
function heldOn({ buttons, axes }: PadLike, { triggerAt }: Tuning['pad']): Set<string> {
  const held = new Set<string>();
  buttons.forEach(({ pressed, value }, i) => {
    if (pressed || value >= triggerAt) held.add(`button ${i}`);
  });
  for (const at of [0, 2]) {
    if (Math.hypot(axes[at] ?? 0, axes[at + 1] ?? 0) > REACHED) held.add(`stick ${at}`);
  }
  return held;
}

/** Remembers a controller between frames. */
export class PadReader {
  private down = new Set<PadButton>();
  private heading = '';
  /** Whether the direction held now was held through a change of screen, and so is spent. */
  private spent = false;
  /** Milliseconds until a held direction steps again. */
  private wait = 0;

  /** Reads this frame's state, `ms` after the last. */
  read(pad: PadLike, ms: number, tuning: Tuning['pad']): PadFrame {
    const held = (button: PadButton): boolean => {
      const it = pad.buttons[BUTTON[button]];
      return !!it && (it.pressed || it.value >= tuning.triggerAt);
    };
    const down = new Set(BUTTONS.filter(held));
    const pressed = new Set([...down].filter((button) => !this.down.has(button)));
    this.down = down;
    const left = stickOf(pad.axes[0] ?? 0, pad.axes[1] ?? 0, tuning);
    const right = stickOf(pad.axes[2] ?? 0, pad.axes[3] ?? 0, tuning);
    return {
      left,
      right,
      pressed,
      firing: down.has('rightTrigger') || down.has('leftTrigger'),
      dashing: down.has('south') || down.has('rightBumper'),
      active: down.size > 0 || left.x !== 0 || left.y !== 0 || right.x !== 0 || right.y !== 0,
      step: this.walk(left, down, ms, tuning),
    };
  }

  /** Counts what is down or pushed now as already used, so that nothing held through a change of screen does anything in the next. */
  forget(): void {
    this.down = new Set(BUTTONS);
    this.spent = true;
  }

  private walk(
    stick: Stick,
    down: ReadonlySet<PadButton>,
    ms: number,
    { repeatFirstMs, repeatNextMs }: Tuning['pad'],
  ): PadFrame['step'] {
    const pushed = Math.max(Math.abs(stick.x), Math.abs(stick.y)) > 0.5;
    const level = Math.abs(stick.x) > Math.abs(stick.y);
    let x = Number(down.has('right')) - Number(down.has('left'));
    let y = Number(down.has('down')) - Number(down.has('up'));
    if (x === 0 && y === 0 && pushed) {
      if (level) x = Math.sign(stick.x);
      else y = Math.sign(stick.y);
    }
    // Along one axis at a time, so that a diagonal never skips an entry.
    if (y !== 0) x = 0;
    if (x === 0 && y === 0) this.spent = false;
    else if (this.spent) return { x: 0, y: 0 };
    const heading = `${x},${y}`;
    const moved = heading !== this.heading;
    this.heading = heading;
    this.wait = moved ? repeatFirstMs : this.wait - ms;
    if (!moved) {
      if (this.wait > 0) return { x: 0, y: 0 };
      this.wait = repeatNextMs;
    }
    return { x: x as -1 | 0 | 1, y: y as -1 | 0 | 1 };
  }
}

/**
 * Every controller plugged in, and the one listened to. Each is read in every
 * frame, also while another has the game, so that a press is new or not by
 * what was held on the same one before it.
 */
export class Controllers {
  private readonly picker = new PadPicker();
  private readonly readers = new Map<number, PadReader>();

  /** Whether the one listened to has gone since: pulled out, or out of power. */
  hasLost(pads: readonly (PadLike | null)[]): boolean {
    return this.picker.hasLost(pads);
  }

  /** This frame of the one listened to, `ms` after the last, or null without one. */
  read(pads: readonly (PadLike | null)[], ms: number, tuning: Tuning['pad']): PadFrame | null {
    const picked = this.picker.pick(pads, tuning);
    for (const index of this.readers.keys()) {
      if (!pads.some((pad) => pad?.connected && pad.index === index)) this.readers.delete(index);
    }
    let frame: PadFrame | null = null;
    for (const pad of pads) {
      if (!pad?.connected) continue;
      const read = this.readerOf(pad.index).read(pad, ms, tuning);
      if (pad === picked) frame = read;
    }
    return frame;
  }

  /** Counts what is held on any of them now as already used: see PadReader.forget. */
  forget(): void {
    for (const reader of this.readers.values()) reader.forget();
  }

  private readerOf(index: number): PadReader {
    const known = this.readers.get(index);
    if (known) return known;
    // A browser shows a controller once something on it is pressed. That press only wakes it.
    const reader = new PadReader();
    reader.forget();
    this.readers.set(index, reader);
    return reader;
  }
}

/** Something a stick's aim may be drawn to. */
export interface PadTarget extends Point {
  readonly radius: number;
}

/**
 * Where a stick aims. The point lies along the stick from the mech, farther
 * the farther it is pushed, so that shells can be placed. It is drawn a
 * share of the way to the enemy nearest that line, and to its distance, so
 * that both arms' shots meet on it.
 *
 * `angle` is where the stick last pointed, and `push` how far, from 0 to 1.
 */
export function padAim(
  from: Point,
  angle: number,
  push: number,
  targets: Iterable<PadTarget>,
  { aimNear, aimFar, pull, pullDeg, pullRange }: Tuning['pad'],
): Point {
  let far = aimNear + (aimFar - aimNear) * push;
  let turn = 0;
  const most = (pullDeg * Math.PI) / 180;
  let least = most;
  for (const target of targets) {
    if (pull <= 0) break;
    const dx = target.x - from.x;
    const dy = target.y - from.y;
    const distance = Math.hypot(dx, dy);
    if (distance > pullRange || distance < 1) continue;
    const off = nearTurn(Math.atan2(dy, dx) - angle);
    // How far the line passes from the enemy's edge: aiming anywhere at a large one is on target.
    const miss = Math.max(0, Math.abs(off) - Math.atan(target.radius / distance));
    if (miss >= least) continue;
    least = miss;
    // Weaker toward the edge of the pull, so that the aim never jumps as an enemy comes into it.
    turn = off * pull * (1 - (miss / most) ** 2);
    far = distance;
  }
  const aim = angle + turn;
  return { x: from.x + Math.cos(aim) * far, y: from.y + Math.sin(aim) * far };
}

/** The same turn, the short way round. */
const nearTurn = (turn: number): number => Math.atan2(Math.sin(turn), Math.cos(turn));
