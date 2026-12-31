import { Vector3, type Camera } from 'three';
import { markColour, Marks, type MarkLook } from '../stage/marks';

/** The looks of what hangs and flies in the air. Vapour covers a little of what is behind it; the rest is light alone. */
const look = (
  colour: number,
  strength: number,
  more: Omit<MarkLook, 'colour' | 'alpha'>,
): MarkLook => ({
  colour: markColour(colour, strength),
  alpha: 1,
  light: 1,
  ...more,
});
export const LOOKS = {
  vapour: look(0xb4b2ae, 0.42, { soft: 1, light: 0.7 }),
  warmVapour: look(0xc99a70, 0.45, { soft: 1, light: 0.7 }),
  ember: look(0xff9040, 3.4, { soft: 0.7 }),
  spark: look(0xffc890, 4, { soft: 0.7 }),
  coldSpark: look(0xbcd8ff, 3, { soft: 0.7 }),
  mote: look(0xffc48a, 0.7, { soft: 0.9 }),
  coldGlow: look(0xa9ccff, 1.4, { soft: 1 }),
  warmGlow: look(0xff8a3c, 1.3, { soft: 1 }),
  white: look(0xe8f1ff, 2.6, { soft: 1 }),
  line: look(0xffc9a0, 3, { soft: 1 }),
  haze: look(0xff7a30, 1.2, { soft: 1 }),
  rim: look(0x9fb8dc, 1.6, { hole: 0.8, soft: 0.95 }),
  spot: look(0xffc9a0, 3, { soft: 1 }),
  streak: look(0xbcd4f4, 0.8, { soft: 0.9 }),
} as const;

const MOST = 900;

const across = new Vector3();
const along = new Vector3();
const middle = new Vector3();
const toEye = new Vector3();

/** What hangs and flies in the air, drawn afresh each frame: puffs, glows, and sparks and streaks drawn out along their way. */
export class Air {
  readonly marks = new Marks(MOST);
  private readonly right = new Vector3();
  private readonly up = new Vector3();
  private readonly eye = new Vector3();

  constructor() {
    this.marks.mesh.renderOrder = 5;
  }

  /** Begins a frame, as `camera` sees it. */
  begin(camera: Camera): void {
    this.marks.clear();
    camera.updateMatrixWorld();
    const { elements } = camera.matrixWorld;
    this.right.set(elements[0], elements[1], elements[2]);
    this.up.set(elements[4], elements[5], elements[6]);
    this.eye.set(elements[12], elements[13], elements[14]);
  }

  /** How much of something at this spot shows, if it is to be gone before it comes within `far` of the lens. */
  clear(x: number, y: number, z: number, far: number): number {
    const share = middle.set(x, y, z).distanceTo(this.eye) / far;
    return Math.min(1, Math.max(0, share * 2 - 1));
  }

  /** A round puff or glow of radius `r` that faces the camera. */
  puff(x: number, y: number, z: number, r: number, how: MarkLook, share: number): void {
    if (share <= 0.003) return;
    middle.set(x, y, z);
    // One that is about to fill the lens fades away instead.
    const near = Math.min(1, middle.distanceTo(this.eye) / (r * 1.6));
    across.copy(this.right).multiplyScalar(r);
    along.copy(this.up).multiplyScalar(r);
    this.marks.add(middle, across, along, how, share * near * near);
  }

  /** A ring of radius `r` that stands across the way the barrel points. */
  ring(at: Vector3, r: number, how: MarkLook, share: number): void {
    if (share > 0.003) this.marks.add(at, across.set(r, 0, 0), along.set(0, r, 0), how, share);
  }

  /** How far off the camera a place is. */
  off(at: Vector3): number {
    return at.distanceTo(this.eye);
  }

  /** A streak from `a` to `b`, `w` wide each way. */
  streak(a: Vector3, b: Vector3, w: number, how: MarkLook, share: number): void {
    if (share <= 0.003) return;
    middle.addVectors(a, b).multiplyScalar(0.5);
    along.subVectors(b, a).multiplyScalar(0.5);
    toEye.subVectors(this.eye, middle);
    across.crossVectors(along, toEye);
    if (across.lengthSq() < 1e-8) return;
    this.marks.add(middle, across.setLength(w), along, how, share);
  }

  end(): void {
    this.marks.upload();
  }

  dispose(): void {
    this.marks.dispose();
  }
}
