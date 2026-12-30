import { Box3, Mesh, Vector3, type Group, type Object3D } from 'three';
import type { Tuning } from '../config/tuning';
import type { Machine } from '../models/machine';
import type { MovingPiece } from '../models/part';
import { Skin } from '../models/skin';

const ahead = new Vector3();

/** How dark it goes as it lies there, and how far it rocks when it lands, in radians. */
const DARK = 0.7;
const ROCKS = 0.14;

/**
 * The front plate of a machine that sheds it (`shedsAt`): it hangs on the
 * machine until that stance, then lets go, falls outward onto its face, lies
 * there going dark and burns away. It goes by the time since it let go, in
 * the machine's own units. The machine must be `fixed`, as the plate is left
 * behind on what stands still.
 */
export class ShedPlate {
  /** Where it let go, in the last pose, in the machine's units on the stage. Null in any other. */
  from: Vector3 | null = null;
  private readonly piece: MovingPiece;
  private readonly carrier: Object3D | null;
  private readonly meshes: readonly Mesh[];
  /** What it wears on the machine, and once it is off. */
  private readonly worn: Skin | null;
  private readonly loose: Skin;
  /** How far its face stands out from where it hangs. */
  private readonly thick: number;
  /** Seconds since it let go, or null while it holds. */
  private age: number | null = null;
  private readonly start = new Vector3();
  private yaw = 0;

  constructor(private readonly machine: Machine) {
    const { shield } = machine.body.moving;
    if (!shield) throw new Error('a machine that sheds its plate needs one');
    this.piece = shield;
    this.carrier = shield.node.parent;
    this.worn = machine.body.shieldSkin;
    this.loose = new Skin(machine.skin, true);
    const meshes: Mesh[] = [];
    const box = new Box3();
    for (const child of shield.node.children) {
      // Lettering keeps its own paint, and goes with the plate.
      if (!(child instanceof Mesh) || child.material !== this.worn?.material) continue;
      meshes.push(child);
      child.geometry.computeBoundingBox();
      if (child.geometry.boundingBox) box.union(child.geometry.boundingBox);
    }
    this.meshes = meshes;
    this.thick = Math.max(0, box.max.z);
  }

  /** Sets the machine up at once in a stance: with its plate, or long without it. */
  land(stance: number): void {
    const { node, restPosition, restRotation } = this.piece;
    this.age = null;
    this.from = null;
    this.carrier?.add(node);
    node.position.copy(restPosition);
    node.rotation.copy(restRotation);
    this.wear(this.worn);
    if (stance < (this.machine.model.shedsAt ?? Infinity)) return;
    node.removeFromParent();
    this.age = Infinity;
  }

  /** Moves on by `dt` seconds, on a machine that stands `deep` times as deep as drawn. */
  pose(stance: number, dt: number, look: Tuning['walk'], deep: number): void {
    this.from = null;
    if (this.age === null) {
      if (stance < (this.machine.model.shedsAt ?? Infinity)) return;
      this.letGo(deep);
    } else if (this.age === Infinity) {
      return;
    } else {
      this.age += dt;
    }
    this.fall(look);
  }

  private letGo(deep: number): void {
    const { node } = this.piece;
    const { root }: { root: Group } = this.machine;
    // It stays where it hung, whatever the machine does next.
    root.attach(node);
    this.start.copy(node.position);
    ahead.set(0, 0, 1).applyQuaternion(node.quaternion);
    this.yaw = Math.atan2(ahead.x, ahead.z);
    this.age = 0;
    this.from = this.start
      .clone()
      .setZ(this.start.z * deep)
      .add(root.position);
    this.wear(this.loose);
    this.loose.uncut();
    this.loose.offline = 0;
  }

  private fall(look: Tuning['walk']): void {
    const { start, yaw, loose, thick, machine } = this;
    const { node } = this.piece;
    const age = (this.age ?? 0) * 1000;
    const share = Math.min(1, age / look.plateFallMs);
    // Out at a steady pace, and down faster and faster, onto its face.
    const out = 1 + (look.plateReach - 1) * share;
    node.position.set(start.x * out, start.y + (thick - start.y) * share * share, start.z * out);
    const lain = Math.max(0, age - look.plateFallMs);
    const rock = Math.sin(lain / 45) * ROCKS * Math.exp(-lain / 160);
    node.rotation.set((Math.PI / 2) * share ** 1.5 + rock, yaw, 0, 'YXZ');
    loose.offline = DARK * Math.min(1, lain / Math.max(1, look.plateLieMs));
    const burnt = (lain - look.plateLieMs) / look.plateBurnMs;
    if (burnt <= 0) return;
    // As tall as it is deep, now that it lies on its face. A cut goes by heights in the world.
    loose.cut(burnt * TALLEST * machine.root.scale.x, 'above');
    if (burnt < 1) return;
    node.removeFromParent();
    this.age = Infinity;
  }

  private wear(skin: Skin | null): void {
    if (skin) for (const mesh of this.meshes) mesh.material = skin.material;
  }

  dispose(): void {
    this.loose.dispose();
  }
}

/** About how high the ends of a plate reach once it lies on its face, in model units. */
const TALLEST = 6;
