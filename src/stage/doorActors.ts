import { Group } from 'three';
import type { Rect } from '../data/schemas';
import type { RoomId, Side } from '../sim/map';
import { doorZones } from '../sim/doors';
import type { World } from '../sim/world';
import { BLOCK_SCALE } from './blocks';
import { DoorLight } from './doorLight';
import { doorwayOf, runsAlongX } from './doorways';
import { addDoorFrame, addDoorLeaf, type DoorSize } from './fixtureForms';
import { closed } from './footwork';
import type { Moment } from './moment';
import { Prop } from './prop';
import { depthOf, type Space } from './space';

/** Doors all come from this seed, so a doorway looks the same from both sides. */
const SEED = 4410;

interface Door {
  readonly side: Side;
  readonly to: RoomId;
  readonly frame: Prop;
  readonly leaf: Prop;
  readonly light: DoorLight;
}

/** What the doors show, for the tests. */
export interface DoorReport {
  readonly side: Side;
  /** How far it has risen: 0 open, 1 shut. */
  readonly shut: number;
}

/**
 * The current room's doors. Each is a slab that sinks into the floor, so an
 * open one leaves a gap in the wall with arrows of light running out through
 * it. A fight brings them all up at once, their teeth lit.
 */
export class DoorActors {
  readonly root = new Group();
  private readonly doors: Door[];
  private shut: number;

  constructor(world: World, space: Space, shadow: boolean) {
    this.shut = world.run?.phase === 'fighting' ? 1 : 0;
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
      const light = new DoorLight(rect, doorway, side, space);
      this.root.add(frame.root, leaf.root, light.mesh);
      return { side, to, frame, leaf, light };
    });
  }

  report(): DoorReport[] {
    return this.doors.map(({ side }) => ({ side, shut: this.shut }));
  }

  draw({ world, tuning, space, dt, time }: Moment): void {
    const { run } = world;
    if (!run) return;
    const look = tuning.fixtures;
    const locked = run.phase === 'fighting';
    this.shut += ((locked ? 1 : 0) - this.shut) * closed(dt, look.doorMs / 1000);
    if (Math.abs((locked ? 1 : 0) - this.shut) < 0.002) this.shut = locked ? 1 : 0;
    const { shut } = this;
    for (const { side, to, frame, leaf, light } of this.doors) {
      leaf.root.position.y = (shut - 1) * (space.plane + 4);
      leaf.root.visible = shut > 0;
      leaf.skin.selected = shut;
      frame.skin.selected = shut;
      frame.skin.offline = 0.6 * (1 - shut);
      // The way you have not been is the brightest, and the way you came the dimmest.
      const known = run.cameBy === side ? 0.35 : run.rooms[to]?.visited ? 0.55 : 1;
      light.show(look.openColor, (1 - shut) * known * look.openLight, time);
    }
  }

  dispose(): void {
    for (const { frame, leaf, light } of this.doors) {
      frame.dispose();
      leaf.dispose();
      light.dispose();
    }
    this.root.removeFromParent();
  }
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
