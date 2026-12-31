import { Matrix4, Vector3, type PerspectiveCamera } from 'three';
import type { Smear } from '../../models/glow';

const NONE: Smear = [0, 0, 0, 0];

const seen = new Vector3();
const before = new Vector3();

/**
 * The smear of a camera that is struck or goes quickly back to the fight, as
 * a real one has while its lens is open. Without it, bright edges leap from
 * place to place in the picture, which is a flicker.
 */
export class CameraSmear {
  private readonly was = new Matrix4();
  private readonly stood = new Vector3();
  private tall = 0;

  /** After a cut nothing has moved. */
  forget(): void {
    this.tall = 0;
  }

  /** From now on it goes by another point, which stands still. */
  regard(at: Vector3): void {
    this.stood.copy(at);
  }

  /**
   * How far the picture is dragged. `at` is what the camera goes by: what
   * moves along with that is not smeared. `tall` is how much of the stage the
   * picture's height takes in, `open` for how many frames like the last one
   * the lens is open, and `most` the furthest it may drag.
   */
  take(camera: PerspectiveCamera, at: Vector3, tall: number, open: number, most: number): Smear {
    const { was, stood } = this;
    const old = this.tall;
    seen.copy(at).applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix);
    before.copy(stood).applyMatrix4(was);
    was.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    stood.copy(at);
    this.tall = tall;
    if (old === 0 || open <= 0) return NONE;
    // It draws in toward the middle as the camera goes off, and the rest of its way is a turn.
    const inward = 1 - tall / old;
    const x = (seen.x - before.x - seen.x * inward) / 2;
    const y = (seen.y - before.y - seen.y * inward) / 2;
    const far = Math.hypot(x, y, inward) * open;
    if (far < 1e-3) return NONE;
    const share = open * Math.min(1, most / far);
    return [x * share, y * share, inward * share, 0];
  }
}
