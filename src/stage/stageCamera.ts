import type { OrthographicCamera } from 'three';
import { place, viewDirection, type Space, type StageView } from './space';

/** How far back the camera stands. An orthographic view looks the same from any distance. */
const DISTANCE = 1500;

/**
 * Points an orthographic camera at the part of the room Phaser's camera
 * shows, leaning by the space's tilt. Phaser scales about the middle of the
 * view, and so does this.
 */
export function aimStageCamera(camera: OrthographicCamera, space: Space, view: StageView): void {
  const halfWidth = view.width / 2 / view.zoom;
  const halfHeight = view.height / 2 / view.zoom;
  camera.left = -halfWidth;
  camera.right = halfWidth;
  camera.top = halfHeight;
  camera.bottom = -halfHeight;
  camera.near = 1;
  camera.far = DISTANCE * 2;
  place(camera.position, space, view.x, view.y, space.plane);
  const direction = viewDirection(space);
  const { x, y, z } = camera.position;
  camera.up.set(0, 1, 0);
  camera.position.set(
    x - direction.x * DISTANCE,
    y - direction.y * DISTANCE,
    z - direction.z * DISTANCE,
  );
  camera.lookAt(x, y, z);
  camera.updateProjectionMatrix();
}
