import { Group, Quaternion, Vector3 } from 'three';
import type { Baked, MeshOptions } from '../../models/bake';
import { podFrame, podSide } from '../../models/forms/scenery';
import { buildingPiece, hang } from '../../models/hung';
import { Skin } from '../../models/skin';
import { finish, type InSteps } from '../../models/steps';

/** How a side of the pod goes when its bolts let it go. Lengths are in model units, times in seconds. */
const THROW = { out: 13, up: 9, gravity: 46, slide: 3.5, slideS: 0.45 };
/** Where the middle of a side is while it is fitted. */
const MIDDLE = new Vector3(0, 7.2, 4.1);
/** How far over the floor it lies when it has fallen flat, and how far down it has to go to be under it. */
const LIES = 0.5;
const UNDER = 1.8;
/** The side that falls the way the mech will go falls this far to one side as well, clear of the camera. */
const CLEAR = 9;

let shapes: { frame: Baked; side: Baked } | null = null;

/** Builds the pod's shapes a little at a time, so that none has to wait for it. */
export function* buildingPod(): InSteps<{ frame: Baked; side: Baked }> {
  if (shapes) return shapes;
  const frame = yield* buildingPiece(8100, podFrame);
  const side = yield* buildingPiece(8110, podSide);
  return (shapes ??= { frame, side });
}

const tipped = new Quaternion();
const sideways = new Vector3(1, 0, 0);

/** A drop pod: it strikes, its four sides are blown off, and what is left burns away. */
export class Pod {
  /** Stands on the floor under it. Scale it to model units. */
  readonly root = new Group();
  private readonly frame = new Skin();
  private readonly shell = new Skin();
  /** One for each side: `turn` faces it, and `side` flies within that. */
  private readonly sides: Group[] = [];

  constructor(options: MeshOptions) {
    const { frame, side } = finish(buildingPod());
    hang(frame, this.frame, this.root, options);
    for (let i = 0; i < 4; i++) {
      const turn = new Group();
      turn.rotation.y = (i * Math.PI) / 2;
      this.root.add(turn);
      const holder = new Group();
      const node = hang(side, this.shell, holder, options);
      // It turns about its own middle.
      node.position.copy(MIDDLE).negate();
      turn.add(holder);
      this.sides.push(holder);
    }
    // Paint that has been through the air, a little browner than a mech's.
    this.shell.setTint('#b8afa0');
    this.frame.setTint('#a39d94');
  }

  /**
   * Puts it `open` seconds after its sides went, or before 0, whole; with
   * `burnt` of it gone, from 0 to 1. `unit` is how many pixels its unit has,
   * and `hand` the side its near one falls to: 1 for its left, -1 for its right.
   */
  pose(open: number, burnt: number, unit: number, hand: number): void {
    this.sides.forEach((side, i) => throwSide(side, Math.max(0, open), i, hand));
    this.frame.glow = open < 0.5 ? 1 : Math.max(0, 1 - (open - 0.5));
    this.root.visible = burnt < 1;
    if (burnt <= 0) return;
    // The frame burns from the top down, and what lies on the floor sinks into it.
    this.frame.cut(16.5 * unit * (1 - burnt), 'below');
    for (const side of this.sides) side.position.y -= UNDER * burnt;
    this.root.traverse((node) => (node.castShadow = false));
  }

  dispose(): void {
    this.root.removeFromParent();
    this.frame.dispose();
    this.shell.dispose();
  }
}

/** Where a side is `t` seconds after it was thrown: outward, turning as it goes, down flat, and a slide. */
function throwSide(side: Group, t: number, i: number, hand: number): void {
  const { out, up, gravity, slide, slideS } = THROW;
  // No two go at quite the same moment or the same way.
  const lively = 1 + ((i * 7) % 5) * 0.06;
  const rise = up * lively;
  const fall = MIDDLE.y - LIES;
  const lands = (rise + Math.sqrt(rise * rise + 2 * gravity * fall)) / gravity;
  const flying = Math.min(t, lands);
  const slid = Math.min(1, Math.max(0, t - lands) / slideS);
  const along = (out * lively * flying) / lands + slide * (1 - (1 - slid) ** 2);
  const high = MIDDLE.y + rise * flying - (gravity * flying * flying) / 2;
  const share = flying / lands;
  const across = i === 0 ? CLEAR * hand : ((i % 3) - 1) * 1.6;
  side.position.set(across * share, Math.max(LIES, high), MIDDLE.z + along);
  // It ends on its outer face: straight over, or, for every other one, the long way round.
  const over = i % 2 ? Math.PI / 2 : -Math.PI * 1.5;
  tipped.setFromAxisAngle(sideways, over * share);
  side.quaternion.copy(tipped);
}
