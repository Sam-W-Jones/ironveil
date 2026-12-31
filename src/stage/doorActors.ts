import { Group, Vector3 } from 'three';
import type { Tuning } from '../config/tuning';
import type { Point, Rect } from '../data/schemas';
import { doorZones, isLocked } from '../sim/doors';
import { OUTWARD, type RoomId, type Side } from '../sim/map';
import type { Run } from '../sim/runState';
import { STEP_MS } from '../sim/time';
import type { World } from '../sim/world';
import { BLOCK_SCALE } from './blocks';
import { DoorBars } from './doorBars';
import { flareOf, rattleOf, slamPosition, slamRank } from './doorTimes';
import { DoorLight } from './doorLight';
import { doorwayOf, runsAlongX } from './doorways';
import { addDoorFrame, addDoorLeaf, type DoorSize } from './fixtureForms';
import { closed } from './footwork';
import { markColour, type MarkLook } from './marks';
import type { Moment } from './moment';
import { Prop } from './prop';
import { chipBurst } from './scarWatch';
import { depthOf, place, type Space } from './space';

/** Doors all come from this seed, so a doorway looks the same from both sides. */
const SEED = 4410;

const at = new Vector3();
const inward = new Vector3();

/** Time since a door's bars set off, in ms: negative before. The first goes `slamMs` after you come in, and each other a little after the last. */
const slammed = ({ sinceEntry }: Run, { run, fixtures }: Tuning, rank: number, alpha = 0): number =>
  (sinceEntry + alpha) * STEP_MS - (run.slamMs + rank * fixtures.slamGapMs);

/** Time since the last push at this door, in ms, or -1 if it was not pushed at. */
const knockedAgo = (run: Run, side: Side, alpha: number): number =>
  run.knockSide === side ? (run.knockAge + alpha) * STEP_MS : -1;

interface Door {
  readonly side: Side;
  readonly to: RoomId;
  readonly frame: Prop;
  readonly leaf: Prop;
  readonly bars: DoorBars;
  readonly light: DoorLight;
  /** The doorway, for how far you are from it. */
  readonly doorway: Rect;
  /** Where its light falls on the floor. */
  readonly glowAt: { readonly x: number; readonly y: number };
  /** Which door of the room slams first: see doorTimes.ts. */
  readonly rank: number;
  /** How far across its bars are, from 0 to 1, and a little more as they overshoot. */
  across: number;
  /** How far up its slab is: 0 open, 1 shut. */
  shut: number;
  /** Whether its bars have met since they last set off, so that their landing is shown once. */
  met: boolean;
}

/** What the doors show, for the tests. */
export interface DoorReport {
  readonly side: Side;
  /** How far the slab has risen: 0 open, 1 shut. */
  readonly shut: number;
  /** How far across its bars are: 0 in their posts, 1 meeting. */
  readonly across: number;
}

/**
 * The current room's doors. Each is a slab that sinks into the floor, so an
 * open one leaves a gap in the wall with arrows of light running out through
 * it. Locked, a door has the slab up, its teeth lit, and two bars across it
 * from its posts, with a lamp where they meet. They slam as you come in, one
 * after another, and the bars draw back when the fight is won, before the slab
 * sinks. All of it follows the simulation's clock, so a run taken up again
 * finds the doors as they were.
 */
export class DoorActors {
  readonly root = new Group();
  private readonly doors: Door[];
  private glow: { key: string; look: MarkLook } | null = null;

  constructor(world: World, space: Space, shadow: boolean) {
    const { run, tuning } = world;
    const locked = run !== null && isLocked(run);
    const sides = doorZones(world).map((zone) => zone.side);
    this.doors = doorZones(world).map(({ side, rect, to }) => {
      const doorway = doorwayOf(world.arena, side, rect);
      const long = runsAlongX(side);
      const size = sizeOf(doorway, long, space);
      const frame = new Prop(SEED, (kit) => addDoorFrame(kit, size), shadow);
      const leaf = new Prop(SEED + 1, (kit) => addDoorLeaf(kit, size), shadow);
      const x = doorway.x + doorway.w / 2;
      const z = depthOf(space, doorway.y + doorway.h / 2);
      frame.root.position.set(x, 0, z);
      leaf.root.position.set(x, 0, z);
      const bars = new DoorBars(size, doorway, side, space, shadow, tuning.fixtures.lampPx);
      const light = new DoorLight(rect, doorway, side, space);
      this.root.add(frame.root, leaf.root, bars.root, light.mesh);
      const glowAt = { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 };
      const rank = slamRank(side, run?.cameBy ?? null, sides);
      // A run taken up in a locked room finds its doors as they were.
      const across =
        locked && run
          ? slamPosition(slammed(run, tuning, rank), tuning.run.barMs, tuning.fixtures.barDamping)
          : 0;
      return {
        side,
        to,
        frame,
        leaf,
        bars,
        light,
        doorway,
        glowAt,
        rank,
        across,
        shut: Math.min(1, across),
        met: across >= 1,
      };
    });
  }

  report(): DoorReport[] {
    return this.doors.map(({ side, shut, across }) => ({ side, shut, across }));
  }

  draw(moment: Moment): void {
    const { world, tuning, space, time, marks } = moment;
    const { run, player } = world;
    if (!run) return;
    const look = tuning.fixtures;
    const locked = isLocked(run);
    const pool = this.glowLook(tuning.sparks.hotColor);
    for (const door of this.doors) {
      const { side, to, frame, leaf, bars, light, doorway, glowAt } = door;
      this.move(door, moment, locked);
      const { shut, across } = door;
      leaf.root.position.y = (shut - 1) * (space.plane + 4);
      leaf.root.visible = shut > 0;
      // The push at it: the bars rattle, and the lamp and the strip flare.
      const since = knockedAgo(run, side, moment.alpha);
      const flare = flareOf(since, look.knockMs) * look.knockFlare;
      // Shut, a door is a strip of light that brightens as you come near, so that no wall is the brightest thing in a fight.
      const near = nearness(player, doorway, look.lockedNearPx, look.lockedFarPx);
      const strength = look.lockedLight + (look.lockedNearLight - look.lockedLight) * near;
      leaf.skin.selected = shut * (strength + flare);
      frame.skin.selected = shut * (strength + flare);
      const glow = look.lockedGlow + (look.lockedNearGlow - look.lockedGlow) * near;
      if (shut > 0.02 && look.lockedGlowPx > 0)
        marks.light(glowAt.x, glowAt.y, look.lockedGlowPx, pool, shut * (glow + flare));
      frame.skin.offline = 0.6 * (1 - shut);
      const lamp =
        (look.lampLight + (look.lampNearLight - look.lampLight) * near) * Math.min(1, across);
      bars.place(
        across,
        rattleOf(since, look.knockMs) * look.knockPx,
        lamp + flare,
        look.lampColor,
      );
      // The way you have not been is the brightest, and the way you came the dimmest.
      const known = run.cameBy === side ? 0.35 : run.rooms[to]?.visited ? 0.55 : 1;
      light.show(look.openColor, (1 - shut) * known * look.openLight, time);
    }
  }

  /** Slams the bars, or draws them back, and raises or sinks the slab, for this frame. */
  private move(
    door: Door,
    { world, tuning, space, dt, alpha, marks }: Moment,
    locked: boolean,
  ): void {
    const { run } = world;
    if (!run) return;
    const { run: timing, fixtures: look } = tuning;
    if (locked) {
      door.across = slamPosition(
        slammed(run, tuning, door.rank, alpha),
        timing.barMs,
        look.barDamping,
      );
      door.shut = Math.min(1, door.across);
      if (door.across >= 1 && !door.met) {
        door.met = true;
        if (dt > 0) this.landing(door, world, space, marks, tuning);
      }
      if (door.across < 0.5) door.met = false;
      return;
    }
    // The bars draw back first, and then the slab sinks.
    if (door.across > 0) {
      door.across =
        look.barBackMs > 0 ? Math.max(0, door.across - dt / (look.barBackMs / 1000)) : 0;
      door.shut = 1;
      door.met = false;
      return;
    }
    door.shut += (0 - door.shut) * closed(dt, look.doorMs / 1000);
    if (door.shut < 0.002) door.shut = 0;
  }

  /** The dust and sparks where a door's bars meet, thrown into the room. */
  private landing(
    { side, glowAt }: Door,
    world: World,
    space: Space,
    marks: Moment['marks'],
    tuning: Tuning,
  ): void {
    const { slamDust, slamSparks, slamSparkColor } = tuning.fixtures;
    place(at, space, glowAt.x, glowAt.y, space.plane * 0.3);
    inward.set(-OUTWARD[side].x, 0.7, -OUTWARD[side].y);
    if (slamDust > 0)
      marks.throw(at, {
        ...chipBurst(tuning.scars, inward),
        count: slamDust,
        spread: 0.9,
        speed: tuning.scars.chipSpeed * 0.5,
        width: tuning.scars.chipPx * 2.2,
        life: 0.9,
      });
    if (slamSparks > 0)
      marks.throw(at, {
        count: slamSparks,
        along: inward,
        spread: 0.7,
        speed: tuning.sparks.speed * 0.8,
        life: tuning.sparks.lifeMs / 1000,
        width: tuning.sparks.size,
        colour: slamSparkColor,
        strength: 1,
      });
  }

  private glowLook(colour: string): MarkLook {
    if (this.glow?.key !== colour)
      this.glow = {
        key: colour,
        look: { colour: markColour(colour), alpha: 1, soft: 1, light: 1 },
      };
    return this.glow.look;
  }

  dispose(): void {
    for (const { frame, leaf, bars, light } of this.doors) {
      frame.dispose();
      leaf.dispose();
      bars.dispose();
      light.dispose();
    }
    this.root.removeFromParent();
  }
}

/** 1 within `near` pixels of the doorway, easing to 0 at `far`. */
export function nearness(at: Point, doorway: Rect, near: number, far: number): number {
  const dx = Math.max(doorway.x - at.x, 0, at.x - (doorway.x + doorway.w));
  const dy = Math.max(doorway.y - at.y, 0, at.y - (doorway.y + doorway.h));
  const share = Math.min(1, Math.max(0, (far - Math.hypot(dx, dy)) / Math.max(1, far - near)));
  return share * share * (3 - 2 * share);
}

/** A doorway's size in the blocks' units. */
function sizeOf(doorway: Rect, long: boolean, space: Space): DoorSize {
  const w = doorway.w / BLOCK_SCALE;
  const d = depthOf(space, doorway.h) / BLOCK_SCALE;
  return {
    length: long ? w : d,
    thick: long ? d : w,
    height: space.plane / BLOCK_SCALE,
    long,
  };
}
