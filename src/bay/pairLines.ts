import {
  AdditiveBlending,
  Color,
  CylinderGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  Quaternion,
  Vector3,
} from 'three';
import type { Mech, MechSlot } from '../models/mech';
import type { SlotName } from '../sim/build';
import { MODEL_SLOT } from '../stage/wear';
import type { BayJoin } from './pairsInfo';

/** The most lines drawn, and how many pieces each is in. */
const MOST = 6;
const PIECES = 26;
/** How thick each kind is, in model units, and its colour: a coupling's is the bay's orange. */
const COUPLING = { radius: 0.055, colour: new Color('#ff6200').multiplyScalar(2.2) };
const FAMILY = { radius: 0.03, colour: new Color('#b9c4cc') };
/** How far a line swings out from the mech, and up, on its way. */
const SWING = 2.6;
const RISE = 1.1;
/** How often a pulse runs along a coupling's line, in seconds. */
const BEAT = 1.6;

const UP = new Vector3(0, 1, 0);

/**
 * The lines in the bay that join two parts that work together. They lie over
 * the mech, so that one from the back to an arm is seen from the front.
 */
export class PairLines {
  readonly root = new Group();
  private readonly mesh: InstancedMesh;
  private readonly from = new Vector3();
  private readonly to = new Vector3();
  private readonly bend = new Vector3();
  private readonly here = new Vector3();
  private readonly next = new Vector3();
  private readonly way = new Vector3();
  private readonly turn = new Quaternion();
  private readonly scale = new Vector3();
  private readonly matrix = new Matrix4();
  private readonly colour = new Color();

  constructor() {
    const material = new MeshBasicMaterial({
      blending: AdditiveBlending,
      depthTest: false,
      depthWrite: false,
      transparent: true,
    });
    this.mesh = new InstancedMesh(
      new CylinderGeometry(1, 1, 1, 6, 1, true),
      material,
      MOST * PIECES,
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    this.mesh.count = 0;
    this.root.add(this.mesh);
  }

  /** Draws them for a mech as it stands now. `time` is in seconds. */
  draw(mech: Mech, joins: readonly BayJoin[], time: number): void {
    let n = 0;
    for (const { slots, coupling } of joins.slice(0, MOST)) {
      const look = coupling ? COUPLING : FAMILY;
      this.end(mech, slots[0], this.from);
      this.end(mech, slots[1], this.to);
      this.swing();
      const beat = (time / BEAT) % 1;
      this.along(0, this.here);
      for (let i = 0; i < PIECES; i++) {
        this.along((i + 1) / PIECES, this.next);
        this.way.subVectors(this.next, this.here);
        const length = this.way.length();
        this.turn.setFromUnitVectors(UP, this.way.divideScalar(length || 1));
        this.scale.set(look.radius, length * 1.02, look.radius);
        this.here.lerp(this.next, 0.5);
        this.mesh.setMatrixAt(n, this.matrix.compose(this.here, this.turn, this.scale));
        // The pulse is brightest at its head, and trails off behind it.
        const behind = (beat - i / PIECES + 1) % 1;
        const lit = coupling ? 0.55 + 1.4 * Math.max(0, 1 - behind * 4) : 0.6;
        this.mesh.setColorAt(n, this.colour.copy(look.colour).multiplyScalar(lit));
        this.here.copy(this.next);
        n += 1;
      }
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  /** Where a line begins on a part, in the turntable's own space. */
  private end(mech: Mech, slot: SlotName, out: Vector3): void {
    const at: MechSlot = MODEL_SLOT[slot];
    const { nodes } = mech.rig;
    const node =
      mech.partIn(at)?.root ??
      (at === 'legs' ? nodes.pelvis : at === 'head' ? nodes.head : nodes.torso);
    node.getWorldPosition(out);
    this.root.worldToLocal(out);
  }

  /** Bends the line round the outside of the mech. */
  private swing(): void {
    this.bend.addVectors(this.from, this.to).multiplyScalar(0.5);
    const away = Math.hypot(this.bend.x, this.bend.z);
    const share = SWING / Math.max(0.3, away);
    this.bend.x += this.bend.x * share;
    this.bend.z += this.bend.z * share;
    this.bend.y += RISE;
  }

  private along(t: number, out: Vector3): void {
    const u = 1 - t;
    out
      .copy(this.from)
      .multiplyScalar(u * u)
      .addScaledVector(this.bend, 2 * u * t)
      .addScaledVector(this.to, t * t);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as MeshBasicMaterial).dispose();
    this.mesh.dispose();
  }
}
