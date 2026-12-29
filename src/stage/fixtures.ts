import { Group, Vector3 } from 'three';
import { benchDistance } from '../sim/salvageBay';
import { currentRoom } from '../sim/runState';
import type { World } from '../sim/world';
import { BLOCK_SCALE } from './blocks';
import { DoorActors, type DoorReport } from './doorActors';
import { addBench, addLift, addStand } from './fixtureForms';
import { closed } from './footwork';
import { markColour, type MarkLook } from './marks';
import type { Moment } from './moment';
import { Prop } from './prop';
import { depthOf, place, type Space } from './space';

const SEED = 9120;

const at = new Vector3();

/** What a room of a run has besides walls and cover, for the tests. */
export interface FixtureReport {
  readonly doors: readonly DoorReport[];
  /** How lit the bench is, from 0 to 1, or null where there is none. */
  readonly bench: number | null;
  /** How lit the lift is, or null where there is none. */
  readonly lift: number | null;
}

/**
 * The doors, the salvage bay's bench and stands, and the lift. Whatever E
 * would do something with is lit, and brightens as you come within reach.
 */
export class Fixtures {
  readonly root = new Group();
  private readonly doors: DoorActors;
  private readonly bench: Prop | null = null;
  private readonly stands: { readonly prop: Prop; readonly x: number; readonly y: number }[] = [];
  private readonly lift: Prop | null = null;
  private glow: { colour: string; look: MarkLook } | null = null;

  constructor(world: World, space: Space, shadow: boolean) {
    this.doors = new DoorActors(world, space, shadow);
    this.root.add(this.doors.root);
    const { bay, lift } = world.room;
    if (!world.run) return;
    const stand = (prop: Prop, x: number, y: number): Prop => {
      prop.root.position.set(x, 0, depthOf(space, y));
      this.root.add(prop.root);
      return prop;
    };
    if (bay) {
      const { x, y, w, h } = bay.bench;
      const size = {
        width: w / BLOCK_SCALE,
        height: space.plane / BLOCK_SCALE,
        depth: depthOf(space, h) / BLOCK_SCALE,
      };
      this.bench = stand(
        new Prop(SEED, (kit) => addBench(kit, size), shadow),
        x + w / 2,
        y + h / 2,
      );
      const radius = (world.tuning.salvage.ringRadius * 1.15) / BLOCK_SCALE;
      for (const spot of bay.stands) {
        const prop = new Prop(SEED + 1, (kit) => addStand(kit, radius), shadow);
        this.stands.push({ prop: stand(prop, spot.x, spot.y), x: spot.x, y: spot.y });
      }
    }
    if (lift) {
      const radius = world.tuning.run.liftRadius / BLOCK_SCALE;
      this.lift = stand(new Prop(SEED + 2, (kit) => addLift(kit, radius), shadow), lift.x, lift.y);
    }
  }

  report(): FixtureReport {
    return {
      doors: this.doors.report(),
      bench: this.bench?.skin.selected ?? null,
      lift: this.lift?.skin.selected ?? null,
    };
  }

  draw(moment: Moment): void {
    const { world, tuning, dt, time, marks, space } = moment;
    const { run, player, floor } = world;
    if (!run) return;
    this.doors.draw(moment);
    const pulse = 0.5 + 0.5 * Math.sin(time * 4);
    const ease = (prop: Prop, to: number): void => {
      prop.skin.selected += (to - prop.skin.selected) * closed(dt, 0.12);
    };
    if (this.bench) {
      const unused = currentRoom(run).kind === 'bay' && !run.rooms[run.roomId]?.benchUsed;
      const near = benchDistance(world, run) <= tuning.run.benchReach;
      ease(this.bench, unused ? (near ? 0.85 + 0.15 * pulse : 0.45) : 0);
      this.bench.skin.offline = unused ? 0 : 0.5;
    }
    for (const { prop, x, y } of this.stands) {
      const taken = !floor.items.some((item) => item.offer && item.x === x && item.y === y);
      const near = Math.hypot(player.x - x, player.y - y) <= tuning.salvage.reach;
      ease(prop, taken ? 0 : near ? 1 : 0.5);
      prop.skin.offline = taken ? 0.6 : 0;
    }
    if (this.lift) {
      const { lift } = run;
      ease(this.lift, lift ? 0.75 + 0.25 * pulse : 0);
      this.lift.skin.offline = lift ? 0 : 0.55;
      if (lift) {
        place(at, space, lift.x, lift.y, 4);
        const { liftRadius } = tuning.run;
        marks.inAir(at, liftRadius * 1.7, this.glowLook(tuning.sparks.hotColor), 0.5 + 0.3 * pulse);
      }
    }
  }

  private glowLook(colour: string): MarkLook {
    if (this.glow?.colour !== colour) {
      this.glow = {
        colour,
        look: { colour: markColour(colour, 0.22), alpha: 1, soft: 1, light: 1 },
      };
    }
    return this.glow.look;
  }

  dispose(): void {
    this.doors.dispose();
    this.bench?.dispose();
    for (const { prop } of this.stands) prop.dispose();
    this.lift?.dispose();
    this.root.removeFromParent();
  }
}
