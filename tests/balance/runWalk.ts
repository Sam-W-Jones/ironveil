import type { Point } from '../../src/data/schemas';
import type { Arena } from '../../src/sim/arena';
import { bodyFits } from '../../src/sim/body';
import type { Build } from '../../src/sim/build';
import { circleTouchesRect } from '../../src/sim/collision';
import { zoneRect } from '../../src/sim/doors';
import { actionFor } from '../../src/sim/interact';
import { SIDES, type RoomId, type Side } from '../../src/sim/map';
import { NO_INPUT, type PlayerInput } from '../../src/sim/player';
import type { Refit } from '../../src/sim/refit';
import { type Run } from '../../src/sim/runState';
import type { World } from '../../src/sim/world';

/**
 * What the run bot and the pilot share: the way through a run. Between fights
 * it repairs, tries parts on, walks round cover to the next door and rides
 * the lift. Each leaves the fight itself to its own code.
 */

/** The grid of the room, in pixels a side, for finding its way round cover. */
export const CELL = 20;
/** Room for the mech's body, and a little to spare. */
export const BODY = 16;

export class RunWalker {
  /** Steps from each cell of the room to the goal, and what it was worked out for. */
  private field = new Map<number, number>();
  private fieldFor = '';
  /** The parts it has seen in the bay. A part it swapped out is new on the floor, so without this it would swap for ever. */
  protected readonly tried = new Set<number>();

  constructor(
    protected readonly world: World,
    protected readonly straight = false,
  ) {}

  /** What it does in the next step, with `fight` called for it while enemies are alive. */
  input(fight: () => PlayerInput): PlayerInput {
    const { world } = this;
    const run = world.run!;
    if (world.refit) {
      for (const item of world.floor.items) this.tried.add(item.id);
      return this.refitInput(world.refit);
    }
    if (run.transition) return NO_INPUT;
    if (world.enemies.length > 0) return fight();
    if (run.phase === 'arriving' || run.phase === 'fighting') return NO_INPUT;
    return this.explore(run);
  }

  /** In the bay: take the part it opened on, then leave. */
  protected refitInput(refit: Refit): PlayerInput {
    const take = refit.age === 0 && this.canFightWith(refit);
    return { ...NO_INPUT, confirm: take, leave: refit.age > 0 };
  }

  /** Whether to open the bay in a quiet room: for a part it has not seen. */
  protected wantsBay(): boolean {
    return this.world.floor.items.some((item) => !this.tried.has(item.id));
  }

  /**
   * Whether it would still have a gun to aim with the part shown fitted. It
   * keeps its distance, so a blade, a shield or a drone alone wins it nothing.
   */
  protected canFightWith({ selected, salvageId }: Refit): boolean {
    const shown = this.world.floor.items.find((item) => item.id === salvageId);
    return !shown || this.hasGun({ [selected]: shown.partId });
  }

  /** Whether an arm of its build, with these changes to it, is a gun that it aims. */
  protected hasGun(changes: Partial<Build>): boolean {
    const { player, content } = this.world;
    const after = { ...player.build, ...changes };
    return [after.leftArm, after.rightArm].some((id) => {
      const arm = content.parts.get(id ?? '');
      return arm?.slot === 'arm' && arm.patternId !== undefined && !arm.auto;
    });
  }

  /** With nothing left to fight: repairs, tries parts on, and goes on to the next room or the lift. */
  private explore(run: Run): PlayerInput {
    const { world } = this;
    const { arena, player } = world;
    const action = actionFor(world);
    if (action === 'repair' || action === 'ride') return { ...NO_INPUT, interact: true };
    // Where the bench mends no pips (threat level 6), lost pips are no reason to go to it.
    const pips = world.threat.benchMendsPips && player.armour.lost > 0;
    const damaged = pips || Object.values(player.armour.offline).includes(true);
    if (arena.bench && damaged && !run.rooms[run.roomId].benchUsed) {
      const { x, y, h } = arena.bench;
      return this.walk({ x: x - BODY - CELL, y: y + h / 2 });
    }
    if (action === 'refit' && this.wantsBay()) {
      return { ...NO_INPUT, interact: true };
    }
    const side = this.nextDoor(run);
    if (side === null) return run.lift ? this.walk(run.lift) : NO_INPUT;
    const { x, y, w, h } = zoneRect(arena, side, world.tuning.run);
    return this.walk({ x: x + w / 2, y: y + h / 2 }, side);
  }

  /** The door toward the nearest room it has not cleared or seen, the boss last. Null once there is none. */
  private nextDoor(run: Run): Side | null {
    const { rooms } = run.map;
    const done = ({ id, encounterId }: { id: RoomId; encounterId: string | null }): boolean =>
      encounterId === null ? run.rooms[id].visited : run.rooms[id].cleared;
    const bossNext = this.straight || rooms.every((room) => room.kind === 'boss' || done(room));
    // Going straight, nothing but the boss is worth the way: the first room found is the nearest.
    const wanted = (room: (typeof rooms)[number]): boolean =>
      this.straight ? room.kind === 'boss' && !done(room) : !done(room);
    const first = new Map<RoomId, Side | null>([[run.roomId, null]]);
    for (const [id, side] of first) {
      const room = rooms[id];
      if (wanted(room) && (room.kind !== 'boss' || bossNext)) return side;
      for (const way of SIDES) {
        const next = room.doors[way];
        if (next !== undefined && !first.has(next)) first.set(next, side ?? way);
      }
    }
    return null;
  }

  walk(goal: Point, side: Side | null = null): PlayerInput {
    const { player, arena } = this.world;
    const at = Math.hypot(goal.x - player.x, goal.y - player.y);
    // The last cell of the way is not enough to be on a door: it walks into the wall.
    const push = { north: [0, -1], east: [1, 0], south: [0, 1], west: [-1, 0] } as const;
    if (side && at < CELL * 1.5) return { ...NO_INPUT, moveX: push[side][0], moveY: push[side][1] };
    const go = inSight(arena, player, goal, BODY)
      ? { x: (goal.x - player.x) / Math.max(at, 4), y: (goal.y - player.y) / Math.max(at, 4) }
      : this.toward(goal);
    return { ...NO_INPUT, moveX: go.x, moveY: go.y };
  }

  /** The way to go to get to `goal` round the cover. */
  toward(goal: Point): Point {
    const { player, arena, run } = this.world;
    const cols = Math.ceil(arena.width / CELL);
    const cellOf = ({ x, y }: Point): number => Math.floor(y / CELL) * cols + Math.floor(x / CELL);
    const middle = (cell: number): Point => ({
      x: ((cell % cols) + 0.5) * CELL,
      y: (Math.floor(cell / cols) + 0.5) * CELL,
    });
    const free = (cell: number): boolean => bodyFits(middle(cell), BODY, arena);
    const end = cellOf(goal);
    const key = `${run?.sector} ${run?.roomId} ${end}`;
    if (key !== this.fieldFor) {
      this.fieldFor = key;
      this.field = new Map([[end, 0]]);
      for (const [cell, steps] of this.field) {
        for (const next of [cell - cols, cell + 1, cell + cols, cell - 1]) {
          // An enemy may stand in a gap narrower than these cells can tell of.
          if (!this.field.has(next) && (free(next) || steps < 2)) this.field.set(next, steps + 1);
        }
      }
    }
    // The farthest cell along the way that it can walk straight to, so legs
    // that glide do not swing from side to side.
    let at = cellOf(player);
    let to = goal;
    const beside = [at, at - cols, at + 1, at + cols, at - 1];
    if (!beside.some((cell) => this.field.has(cell))) {
      // In the corner between two blocks neither its own cell nor any beside it
      // has room: it backs out to the nearest that does.
      const off = (cell: number): number =>
        Math.hypot(middle(cell).x - player.x, middle(cell).y - player.y);
      const near = [...this.field.keys()].reduce((a, b) => (off(b) < off(a) ? b : a), end);
      if (off(near) < CELL * 3) return towards(player, middle(near));
    }
    for (let ahead = 0; ahead < 8; ahead++) {
      const steps = (cell: number): number => this.field.get(cell) ?? Infinity;
      const next = [at - cols, at + 1, at + cols, at - 1].reduce((a, b) =>
        steps(b) < steps(a) ? b : a,
      );
      if (steps(next) >= steps(at)) break;
      if (ahead > 0 && !inSight(arena, player, middle(next), BODY)) break;
      at = next;
      to = middle(at);
    }
    return towards(player, to);
  }
}

/** The way from one point to another, of length 1. */
function towards(from: Point, to: Point): Point {
  const length = Math.max(1e-6, Math.hypot(to.x - from.x, to.y - from.y));
  return { x: (to.x - from.x) / length, y: (to.y - from.y) / length };
}

/**
 * Whether a circle of `radius` could go straight from one point to the other
 * without meeting cover. It leaves out the ends, since a mech leaning on
 * cover is closer to it than the radius already.
 */
export function inSight(arena: Arena, from: Point, to: Point, radius: number): boolean {
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  for (let at = 20; at < length - 20; at += 8) {
    const x = from.x + ((to.x - from.x) * at) / length;
    const y = from.y + ((to.y - from.y) * at) / length;
    if (arena.cover.some((block) => circleTouchesRect(x, y, radius, block))) return false;
  }
  return true;
}
