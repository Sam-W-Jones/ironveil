import { Color, Vector3 } from 'three';
import type { Tuning } from '../config/tuning';
import { circleTouchesRect } from '../sim/collision';
import type { Arena } from '../sim/arena';
import type { World } from '../sim/world';
import { hashOf } from './effects';
import { ScarBatch, NEVER, type ScarWrite } from './scarBatch';
import { KIND } from './scarShader';
import { sectorLight } from './sectorLight';
import { depthOf, place, type Space } from './space';

/** Marks a ring keeps beyond its limit, so that the oldest can fade out before their places are used again. */
const SPARE = 24;
/** The most marks of tracks, which have places of their own, so that they never push a scorch out. */
const TREADS = 240;
/** Room for every mark there can be: the most the tuning allows, those of tracks, and the spare of all three rings. */
const SLOTS = 940;
/** The height a mark lies at over the floor, under the rings and shadows that are drawn on it. */
const LEVEL = 0.4;
/** How many scorches may darken the same spot: a third there adds nothing, so that a fight held in one place cannot make a black hole. */
export const HEAP = 2;
/** How far a scorch's dark middle reaches, as a share of its square's half width. */
const BODY = 0.65;

const at = new Vector3();
const across = new Vector3();
const along = new Vector3();
const factor = new Color();

/** The places one kind of mark may take, used round and round, oldest first. */
class Ring {
  private head = 0;
  private live = 0;

  constructor(
    readonly first: number,
    readonly slots: number,
    readonly cap: number,
  ) {}

  get size(): number {
    return this.live;
  }

  /** The slot for the next mark, and the slot of the one it pushes out of the limit, or -1. */
  next(): { slot: number; pushed: number } {
    const slot = this.first + this.head;
    const pushed =
      this.live >= this.cap ? this.first + ((this.head - this.cap + this.slots) % this.slots) : -1;
    this.head = (this.head + 1) % this.slots;
    this.live = Math.min(this.cap, this.live + 1);
    return { slot, pushed };
  }
}

/** What the browser tests may ask of the marks. */
export interface ScarReport {
  /** How many are on the floor, not counting those fading out. */
  readonly live: number;
  /** The most there may be. */
  readonly most: number;
}

/**
 * What a fight leaves on the floor (plan, Phase 9, task 4): scorches where
 * shells land and machines die, the pieces of what died, and pocks where
 * shots struck cover. All of it is one draw, with a limit; the oldest fade
 * out, and a new room starts clean. It reads the world and never changes it.
 *
 * What each mark looks like is in scarShader.ts, and what makes one is in
 * scarWatch.ts. Every mark is turned, sized and shaped by a hash of where it
 * lies, never by chance, so the same fight leaves the same marks.
 */
export class Scars {
  readonly mesh;
  private readonly batch = new ScarBatch(SLOTS);
  private clock = 0;
  private look: Tuning['scars'] | null = null;
  private space: Space | null = null;
  private arena: Arena | null = null;
  private big = new Ring(0, 1, 1);
  private small = new Ring(1, 1, 1);
  private treads = new Ring(2, 1, 1);
  private made = '';
  /** The scorches that darken the floor, newest last, to see when a spot is full. */
  private spots: { x: number; y: number; reach: number }[] = [];
  /** What the marks belong to: the room, as the world has it. */
  private room: readonly unknown[] = [];
  private tick = 0;
  /** How much stronger the marks are on this room's floor: see `dimGain`. */
  private gain = 1;
  /** Whether the first draw is still to come: see `warm`. */
  private warming = false;

  constructor() {
    this.mesh = this.batch.mesh;
    // Under every light, shadow and mark that is drawn on the floor.
    this.mesh.renderOrder = 0.3;
  }

  /** How many there are and may be, for the tests. */
  report(): ScarReport {
    return { live: this.big.size + this.small.size, most: this.big.cap + this.small.cap };
  }

  /**
   * Starts a frame, `dt` seconds on. A room that is not the one the marks
   * were made in, or a world that began again, wipes them.
   */
  begin(world: World, space: Space, dt: number): void {
    const { run, arena } = world;
    const room = [run, run?.roomId, arena.walls];
    if (world.tick < this.tick || room.some((part, i) => part !== this.room[i])) this.clear();
    this.tick = world.tick;
    this.room = room;
    this.arena = arena;
    this.look = world.tuning.scars;
    this.gain = dimGain(this.look, sectorLight(world).floor);
    if (this.space && this.space.tilt !== space.tilt) this.clear();
    this.space = space;
    this.layout(this.look);
    this.clock += dt;
  }

  /** Ends a frame: what was added since `begin` goes to the graphics. */
  end(): void {
    const fade = (this.look?.fadeMs ?? 1000) / 1000;
    this.batch.flush(this.clock, fade, this.warming);
    this.warming = false;
  }

  /** Makes the first draw happen with the first frame, so that no scorch waits to have its shader built. */
  warm(): void {
    this.warming = true;
  }

  /** Wipes every mark. */
  clear(): void {
    this.batch.clear();
    this.big = new Ring(this.big.first, this.big.slots, this.big.cap);
    this.small = new Ring(this.small.first, this.small.slots, this.small.cap);
    this.spots = [];
    this.treads = new Ring(this.treads.first, this.treads.slots, this.treads.cap);
  }

  dispose(): void {
    this.batch.dispose();
  }

  /** Whether a circle at (x, y) lies on open floor: clear of the walls and everything on it. */
  open(x: number, y: number, radius: number): boolean {
    const { arena } = this;
    if (!arena) return false;
    const { floor } = arena;
    if (x < floor.x + radius || y < floor.y + radius) return false;
    if (x > floor.x + floor.w - radius || y > floor.y + floor.h - radius) return false;
    return !arena.cover.some((block) => circleTouchesRect(x, y, radius, block));
  }

  /**
   * A scorch: soft, uneven and darker than the floor, with a faint paler ring
   * round it. `reach` is how far its dark middle goes, `dark` how dark it is
   * there, and `delay` seconds pass before it begins to show.
   */
  scorch(x: number, y: number, reach: number, dark: number, delay = 0): void {
    const { look } = this;
    if (!look || reach <= 0 || dark <= 0) return;
    dark = Math.min(MOST_DARK, dark * this.gain);
    const half = reach / BODY;
    const turn = hashOf(x, y, 1) * Math.PI * 2;
    const variant = Math.floor(hashOf(x, y, 2) * 4);
    // A spot that has its three is dark enough: this one takes a place, so that the order of the ring holds, and shows nothing.
    const full =
      this.spots.filter((s) => Math.hypot(s.x - x, s.y - y) < s.reach + reach).length >= HEAP;
    if (!full) {
      this.spots.push({ x, y, reach });
      if (this.spots.length > this.big.cap) this.spots.shift();
    }
    this.lay(this.big, {
      x,
      y,
      a: half,
      b: half,
      turn,
      tint: [1, 1, 1, full ? 0 : look.ring],
      shape: [KIND.scorch, hashOf(x, y, 3) * 50, full ? 0 : dark, variant],
      delay,
      settle: look.settleMs / 1000,
    });
  }

  /**
   * A flat piece of a machine, in its paint, dulled: a plate, or a shard of
   * something that broke. `size` is its width.
   */
  piece(x: number, y: number, size: number, paint: string, plate: boolean, delay: number): void {
    const { look } = this;
    if (!look) return;
    const sort = plate ? KIND.plate : KIND.shard;
    const vary = 0.85 + 0.25 * hashOf(x, y, 5);
    const [r, g, b] = pieceFactor(
      paint,
      look.plateDull,
      1 + (look.plateLift * vary - 1) * this.gain,
    );
    this.lay(this.big, {
      x,
      y,
      a: size / 2,
      b: (size / 2) * (plate ? 0.5 + 0.4 * hashOf(x, y, 6) : 0.8),
      turn: hashOf(x, y, 7) * Math.PI * 2,
      tint: [r, g, b, 0],
      shape: [sort, hashOf(x, y, 8) * 50, 1, 0],
      delay,
      settle: 0.15,
    });
  }

  /** Where something heavy struck the floor and broke it: cracks out to `reach`, round a crushed middle. */
  crack(x: number, y: number, reach: number, dark: number, delay = 0): void {
    this.lay(this.big, {
      ...{ x, y, a: reach, b: reach, delay, settle: 0.06 },
      turn: hashOf(x, y, 13) * Math.PI * 2,
      tint: [1, 1, 1, 0],
      shape: [KIND.crack, hashOf(x, y, 14) * 50, dark, 0],
    });
  }

  /**
   * Scratches where something slid over the floor from (x1, y1) to (x2, y2),
   * `wide` across, drawn as it goes, over `seconds`.
   */
  gouge(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    wide: number,
    dark: number,
    seconds: number,
  ): void {
    const { space } = this;
    if (!space) return;
    // The way over the floor itself, which the room is stretched along: `lay` stretches it again.
    const [dx, dy] = [x2 - x1, y2 - y1];
    const length = Math.hypot(dx, dy);
    if (length < 1) return;
    this.lay(this.big, {
      ...{ x: (x1 + x2) / 2, y: (y1 + y2) / 2, a: wide / 2, b: length / 2 },
      // A mark's length lies across the way of its turn.
      turn: Math.atan2(-dx, dy),
      tint: [1, 1, 1, 0],
      shape: [KIND.gouge, hashOf(x1, y2, 15) * 50, dark, 0],
      ...{ delay: 0, settle: seconds },
    });
  }

  /** A pock, or a little grit, where a shot struck something at the foot of a block. */
  pock(x: number, y: number): void {
    const { look } = this;
    if (!look) return;
    const grit = hashOf(x, y, 9) < look.gritShare;
    const half = (look.pockPx / 2) * (grit ? 3.2 : 1) * (0.8 + 0.5 * hashOf(x, y, 10));
    this.lay(this.small, {
      x,
      y,
      a: half,
      b: half,
      turn: hashOf(x, y, 11) * Math.PI * 2,
      tint: [1, 1, 1, 0],
      shape: [
        grit ? KIND.grit : KIND.pock,
        hashOf(x, y, 12) * 50,
        Math.min(MOST_DARK, look.pockDark * this.gain),
        0,
      ],
      delay: 0,
      settle: 0.05,
    });
  }

  /**
   * What a track leaves on the floor from (x1, y1) to (x2, y2): `bars` across
   * a strip `wide` wide, or with none, a scrape. It fades by itself after
   * `seconds`. Those of one trail meet end to end.
   */
  tread(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    wide: number,
    bars: number,
    dark: number,
    seconds: number,
  ): void {
    const { space } = this;
    if (!space || dark <= 0) return;
    const [dx, dy] = [x2 - x1, y2 - y1];
    this.lay(this.treads, {
      ...{ x: (x1 + x2) / 2, y: (y1 + y2) / 2, a: wide / 2, b: Math.hypot(dx, dy) / 2 },
      // A mark's length lies across the way of its turn.
      turn: Math.atan2(-dx, dy),
      tint: [1, 1, 1, 0],
      shape: [KIND.tread, hashOf(x1, y2, 17) * 50, dark, bars],
      ...{ delay: 0, settle: 0.12, lasts: seconds },
    });
  }

  private lay(
    ring: Ring,
    mark: {
      x: number;
      y: number;
      a: number;
      b: number;
      turn: number;
      tint: ScarWrite['tint'];
      shape: ScarWrite['shape'];
      delay: number;
      settle: number;
      /** How many seconds it stays. For good, unless given. */
      lasts?: number;
    },
  ): void {
    const { space } = this;
    if (!space) return;
    const { x, y, a, b, turn, tint, shape, delay, settle, lasts } = mark;
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    place(at, space, x, y, LEVEL);
    // Lying on the floor as the room does: a mark one way across is as wide on the screen as the other.
    across.set(cos * a, 0, depthOf(space, sin * a));
    along.set(-sin * b, 0, depthOf(space, cos * b));
    const { slot, pushed } = ring.next();
    // One that goes by itself has gone by the time its place is used again.
    if (pushed >= 0 && !lasts) this.batch.fadeAt(pushed, this.clock);
    this.batch.write(slot, {
      at,
      across,
      along,
      tint,
      shape,
      timing: [this.clock + delay, lasts ? this.clock + lasts : NEVER, settle],
    });
  }

  /** Gives the two rings the places the tuning's limit asks for, and wipes the marks if it changed. */
  private layout({ most, chipShare }: Tuning['scars']): void {
    const made = `${most} ${chipShare}`;
    if (made === this.made) return;
    this.made = made;
    const small = Math.max(1, Math.round(most * chipShare));
    const big = Math.max(1, Math.round(most) - small);
    this.batch.clear();
    this.big = new Ring(0, big + SPARE, big);
    this.small = new Ring(big + SPARE, small + SPARE, small);
    this.treads = new Ring(big + small + 2 * SPARE, TREADS + SPARE, TREADS);
  }
}

/** The darkest any mark is at its heart, however dim the floor. */
const MOST_DARK = 0.85;

/** How many times stronger the marks are on a floor of this light: 1 where it is bright, and up to 1 + dimGain where it is black. */
export function dimGain({ dimGain: most, dimBelow }: Tuning['scars'], floor: number): number {
  return 1 + most * Math.max(0, 1 - floor / dimBelow);
}

/**
 * What the floor is multiplied by under a piece: the machine's paint with
 * most of its colour gone, and as much lighter than the floor as `lift` says.
 */
export function pieceFactor(paint: string, dull: number, lift: number): [number, number, number] {
  factor.set(paint);
  const grey = 0.2126 * factor.r + 0.7152 * factor.g + 0.0722 * factor.b;
  const mix = (channel: number): number =>
    lift * (1 + (Math.max(0.15, channel / Math.max(1e-3, grey)) - 1) * dull);
  return [mix(factor.r), mix(factor.g), mix(factor.b)];
}
