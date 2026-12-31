import { Group, Vector3 } from 'three';
import type { CueOf, PropDef } from '../../data/sceneSchemas';
import { hashOf } from '../effects';
import type { Moment } from '../moment';
import { roomYOf } from '../space';
import type { CueStage } from './cuePlayer';
import { Pod } from './pod';
import { Rubble, type Strike } from './rubble';
import type { PathPoint } from './track';

/** What a scene stands and drops on the stage: pods, and pieces of a roof. */

/** How a scene puts something on its path: where it is on the stage, the way it faces, and 1, or -1 where its left is its right. */
export type Placing = (
  path: PropDef['path'],
  time: number,
) => { at: Vector3; yaw: number; hand: number } & Pick<PathPoint, 'pitch'>;

const at = new Vector3();

export class Scenery {
  readonly root = new Group();
  private readonly pods: { readonly def: PropDef; pod: Pod | null }[];
  private readonly roofs: { readonly cue: CueOf<'roof'>; rubble: Rubble | null; laid: boolean }[];

  constructor(
    props: readonly PropDef[],
    roofs: readonly CueOf<'roof'>[],
    /** The mark, on the stage's floor. */
    private readonly mark: Vector3,
    private readonly placing: Placing,
    /** When the camera goes home: what lies about must be gone by the end of that. */
    private readonly homeAt: number,
  ) {
    this.pods = props.map((def) => ({ def, pod: null }));
    this.roofs = roofs.map((cue) => ({ cue, rubble: null, laid: false }));
  }

  /** Where the first prop's middle is now, or null without one. */
  spot(): Vector3 | null {
    const pod = this.pods[0]?.pod;
    return pod ? pod.root.position : null;
  }

  pose(time: number, stage: CueStage, moment: Moment): void {
    for (const each of this.pods) {
      const { def } = each;
      if (!each.pod) {
        each.pod = new Pod(moment.mesh);
        this.root.add(each.pod.root);
      }
      const { root } = each.pod;
      const { at: place, yaw, pitch, hand } = this.placing(def.path, time);
      root.position.copy(place);
      root.rotation.set((pitch * Math.PI) / 180, yaw, 0, 'YXZ');
      root.scale.setScalar(stage.unit);
      const [from, to] = def.gone;
      const burnt = Math.min(1, Math.max(0, (time - from) / Math.max(1e-6, to - from)));
      each.pod.pose((time - def.opens) * stage.seconds, burnt, stage.unit, hand);
    }
    for (const each of this.roofs) this.drop(each, time, stage, moment);
  }

  private drop(
    each: Scenery['roofs'][number],
    time: number,
    stage: CueStage,
    moment: Moment,
  ): void {
    const { cue } = each;
    const { unit, seconds } = stage;
    const { mark } = this;
    if (!each.rubble) {
      const seed = 1 + Math.floor(hashOf(mark.x, mark.z, 21) * 4096);
      const [from, to] = [cue.at * seconds, cue.until * seconds];
      each.rubble = new Rubble(cue.count, from, to, cue.reach, seed, moment.mesh);
      each.rubble.root.position.copy(mark);
      each.rubble.root.scale.setScalar(unit);
      this.root.add(each.rubble.root);
    }
    const gone = Math.max(0, (time - this.homeAt) / Math.max(1e-6, 1 - this.homeAt));
    each.rubble.pose(time * seconds, Math.min(1, gone * 1.3), (strike) =>
      this.strike(strike, stage, moment),
    );
    if (gone <= 0 || each.laid) return;
    each.laid = true;
    // What is left on the floor of the fight is flat: nothing there can stand in the way.
    const { scars } = moment.marks;
    for (const { x, z, size } of each.rubble.resting()) {
      const [px, py] = [mark.x + x * unit, roomYOf(moment.space, mark.z + z * unit)];
      if (scars.open(px, py, 6)) scars.piece(px, py, size * 1.6 * unit, '#6d6a64', size > 1, 0.1);
    }
  }

  /** What a piece of roof does where it strikes. */
  private strike({ x, z, size }: Strike, stage: CueStage, { marks, space, tuning }: Moment): void {
    const { unit, dust } = stage;
    at.set(this.mark.x + x * unit, unit * 0.4, this.mark.z + z * unit);
    const { sceneDust, scars } = tuning;
    dust.throw(at, {
      count: 7,
      from: unit * 0.8,
      reach: unit * 5 * size,
      lift: unit * 2.2,
      size: unit * 3.4 * size,
      life: sceneDust.lifeMs / 1500,
      thick: 0.4 * sceneDust.thick,
    });
    marks.throw(at, {
      count: 7,
      along: up,
      ...{ spread: 0.7, speed: 34 * unit, life: 0.9, width: 1.5 },
      colour: scars.chipColor,
      strength: scars.chipStrength,
      light: 0,
    });
    const [px, py] = [at.x, roomYOf(space, at.z)];
    if (marks.scars.open(px, py, 4)) marks.scars.crack(px, py, size * 3.2 * unit, 0.45);
    stage.shake(0.16 * size);
    stage.play('rubble');
  }

  dispose(): void {
    for (const { pod } of this.pods) pod?.dispose();
    for (const { rubble } of this.roofs) rubble?.dispose();
    this.root.removeFromParent();
  }
}

const up = new Vector3(0, 1, 0);
