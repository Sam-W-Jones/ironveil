import { Mesh, Vector3, type Object3D } from 'three';
import type { Box } from './bayView';
import { FIT_HEIGHT, FOV, LOOK_AT, shownBy } from './studio';

/** How far off the camera has to stand for a mech to fit the bay, whichever way it is turned. */

/** What the bay's camera needs to know of a mech's size, in model units. */
export interface Bulk {
  /** How high it seems from there with its highest part turned to the front. */
  readonly top: number;
  /** From the middle of the turntable to what sticks out farthest. */
  readonly reach: number;
}

/** As high as a mech may seem and stay clear of the hint along the top. One with a gun on its back, or a back part on its shoulder, is higher. */
const FITS_TOP = 11.1;
/** How far off the camera stands of the usual mech. */
const STANDS = FIT_HEIGHT / 2 / Math.tan((FOV * Math.PI) / 360);

/** Measures a mech as it stands. It walks every vertex, so it is for when one is built. */
export function bulkOf(root: Object3D): Bulk {
  const at = new Vector3();
  let [top, reach] = [0, 0];
  root.updateMatrixWorld(true);
  root.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    const places = node.geometry.getAttribute('position');
    for (let i = 0; i < places.count; i++) {
      at.fromBufferAttribute(places, i).applyMatrix4(node.matrixWorld);
      const out = Math.hypot(at.x, at.z);
      reach = Math.max(reach, out);
      // What stands out from the middle comes nearer the lens as it turns, and seems the higher for it.
      top = Math.max(top, LOOK_AT + ((at.y - LOOK_AT) * STANDS) / (STANDS - out));
    }
  });
  return { top, reach };
}

/** How many times as far off as usual the camera stands, at least 1, for all of the mech to be within `box` on a page this high. */
export function standOff({ top, reach }: Bulk, box: Box, height: number): number {
  // What the box shows from side to side with the camera where it usually is.
  const across = (shownBy(box, height) * box.width) / height;
  return Math.max(1, top / FITS_TOP, (reach * 2) / across);
}
