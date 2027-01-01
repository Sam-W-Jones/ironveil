import { Group, Vector3 } from 'three';
import type { CueDef, CueOf, PropDef } from '../../data/sceneSchemas';
import { hashOf } from '../effects';
import type { Moment } from '../moment';
import { roomYOf } from '../space';
import { Broken } from './broken';
import type { CueStage } from './cuePlayer';
import { Night } from './night';
import { Pod } from './pod';
import { Rubble, type Strike } from './rubble';
import { Scraps } from './scraps';
import type { PathPoint } from './track';

/** What a scene stands and drops on the stage: pods, pieces of a roof, and what it breaks out of the floor. */

/** How a scene puts something on its path: where it is on the stage, the way it faces, and 1, or -1 where its left is its right. */
export type Placing = (
  path: PropDef['path'],
  time: number,
) => { at: Vector3; yaw: number; hand: number } & Pick<PathPoint, 'pitch'>;

/** How long after a blow a floor still gives way round what stands on it, in seconds. */
const SETS = 0.2;

const at = new Vector3();
const spot = new Vector3();

export class Scenery {
  readonly root = new Group();
  private readonly pods: { readonly def: PropDef; pod: Pod | null }[];
  private readonly roofs: { readonly cue: CueOf<'roof'>; rubble: Rubble | null; laid: boolean }[];
  private readonly floors: { readonly cue: CueOf<'floor'>; broken: Broken | null; fell: boolean }[];
  private readonly nights: { readonly cue: CueOf<'night'>; night: Night | null }[];
  private readonly loose: { readonly cue: CueOf<'scraps'>; scraps: Scraps | null }[];

  constructor(
    props: readonly PropDef[],
    cues: readonly CueDef[],
    /** The mark, on the stage's floor. */
    private readonly mark: Vector3,
    private readonly placing: Placing,
    /** When the camera goes home: what lies about must be gone by the end of that. */
    private readonly homeAt: number,
    /** What makes one showing's broken floor unlike the next. */
    private readonly seed: number,
  ) {
    const of = <K extends CueDef['kind']>(kind: K): CueOf<K>[] =>
      cues.filter((cue): cue is CueOf<K> => cue.kind === kind);
    this.pods = props.map((def) => ({ def, pod: null }));
    this.roofs = of('roof').map((cue) => ({ cue, rubble: null, laid: false }));
    this.floors = of('floor').map((cue) => ({ cue, broken: null, fell: false }));
    this.nights = of('night').map((cue) => ({ cue, night: null }));
    this.loose = of('scraps').map((cue) => ({ cue, scraps: null }));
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
    for (const each of this.nights) {
      if (!each.night) {
        each.night = new Night(this.mark, hashOf(this.mark.x, this.seed % 997, 5));
        this.root.add(each.night.mesh);
      }
      const { at: from, until } = each.cue;
      each.night.pose(
        time < from ? 0 : 1 - Math.min(1, Math.max(0, time / until - 1) * 8),
        moment.tuning,
      );
    }
    for (const each of this.roofs) this.drop(each, time, stage, moment);
    for (const each of this.loose) this.blowAbout(each, time, stage, moment);
    for (const each of this.floors) this.breakUp(each, time, stage, moment);
  }

  /** How far the camera is on its way home: what lies about goes with it. */
  private goneAt(time: number): number {
    return Math.min(1, Math.max(0, (time - this.homeAt) / Math.max(1e-6, 1 - this.homeAt)) * 1.3);
  }

  private blowAbout(
    each: Scenery['loose'][number],
    time: number,
    stage: CueStage,
    { mesh, floor, tuning }: Moment,
  ): void {
    const { cue } = each;
    const { mark, seed } = this;
    const { unit, seconds, blow } = stage;
    if (!each.scraps && floor) {
      const shadow = mesh.shadow !== false;
      each.scraps = new Scraps(seed + 5, cue.count, cue.reach, floor, mark, unit, shadow);
      this.root.add(each.scraps.slabs.mesh);
    }
    const since = blow ? time * seconds - blow.when : -1;
    const lit = this.litFrom(mark, stage);
    if (each.scraps) stage.tint(mark, each.scraps.slabs.tint);
    each.scraps?.pose((time - cue.at) * seconds, since, this.goneAt(time), tuning.sceneFloor, lit);
  }

  private breakUp(
    each: Scenery['floors'][number],
    time: number,
    stage: CueStage,
    { mesh, floor, tuning }: Moment,
  ): void {
    const { cue } = each;
    const { unit, seconds } = stage;
    if (!each.broken) {
      if (time < cue.at || !floor) return;
      const spot = stage.spot(cue.who, cue.on, cue.by).setY(0);
      const shadow = mesh.shadow !== false;
      each.broken = new Broken(
        this.seed,
        cue.reach,
        cue.high,
        floor,
        spot,
        unit,
        shadow,
        stage.looks,
      );
      this.root.add(each.broken.slabs.mesh);
    }
    const { broken } = each;
    const since = (time - cue.at) * seconds;
    const falls = (cue.until - cue.at) * seconds;
    const lit = this.litFrom(broken.slabs.mesh.position, stage);
    stage.tint(broken.slabs.mesh.position, broken.slabs.tint);
    // Its legs are down a moment after the blow.
    if (since < SETS) for (const spot of stage.touches()) broken.hold(spot);
    broken.pose(since, falls, this.goneAt(time), tuning.sceneFloor, lit);
    if (each.fell || since < falls + Broken.fallsFor) return;
    each.fell = true;
    stage.play('settle');
    stage.dust.throw(broken.fallen(at), {
      ...{ count: 5, from: unit * 0.4, reach: unit * 2.4, lift: unit * 0.8, size: unit * 1.8 },
      ...{ life: tuning.sceneDust.lifeMs / 1600, thick: 0.35 * tuning.sceneDust.thick },
    });
  }

  /** How bright the floor is round a point of the stage, by model units from it. */
  private litFrom(middle: Vector3, { lit, unit }: CueStage): (x: number, z: number) => number {
    return (x, z) => lit(spot.set(middle.x + x * unit, 0, middle.z + z * unit));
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
    for (const { broken } of this.floors) broken?.dispose();
    for (const { scraps } of this.loose) scraps?.dispose();
    for (const { night } of this.nights) night?.dispose();
    this.root.removeFromParent();
  }
}

const up = new Vector3(0, 1, 0);
