import { OrthographicCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { aimStageCamera } from '../../src/stage/stageCamera';
import { place, roomYOf, seenAt, yawOf, type Space, type StageView } from '../../src/stage/space';

const TILTS = [10, 30, 42, 55, 65].map((deg) => (deg * Math.PI) / 180);
const spaces: Space[] = TILTS.map((tilt) => ({ tilt, plane: 38 }));
const VIEW: StageView = { x: 500, y: 300, width: 960, height: 540, zoom: 1 };

/** The pixel of the 960 by 540 view that the stage's camera draws a point at. */
function pixelOf(space: Space, view: StageView, point: Vector3): { x: number; y: number } {
  const camera = new OrthographicCamera();
  aimStageCamera(camera, space, view);
  camera.updateMatrixWorld(true);
  const seen = point.clone().project(camera);
  return { x: ((seen.x + 1) / 2) * view.width, y: ((1 - seen.y) / 2) * view.height };
}

/** The pixel Phaser's camera draws a room point at. */
const phaserPixel = (view: StageView, x: number, y: number) => ({
  x: (x - view.x) * view.zoom + view.width / 2,
  y: (y - view.y) * view.zoom + view.height / 2,
});

describe('the stage and the bullets line up', () => {
  it('draws a point on the bullets’ plane at the pixel Phaser does, to a hundredth', () => {
    for (const space of spaces) {
      for (const view of [VIEW, { ...VIEW, x: 640, y: 450, zoom: 2 }]) {
        for (const [x, y] of [
          [500, 300],
          [24, 24],
          [1256, 696],
          [731.5, 88.25],
        ] as const) {
          const point = place(new Vector3(), space, x, y, space.plane);
          const drawn = pixelOf(space, view, point);
          const expected = phaserPixel(view, x, y);
          expect(Math.abs(drawn.x - expected.x)).toBeLessThan(0.01);
          expect(Math.abs(drawn.y - expected.y)).toBeLessThan(0.01);
        }
      }
    }
  });

  it('agrees with the camera about where a lower or higher point appears', () => {
    for (const space of spaces) {
      for (const height of [0, 12, 38, 70]) {
        const point = place(new Vector3(), space, 420, 260, height);
        const drawn = pixelOf(space, VIEW, point);
        const seen = seenAt(space, point);
        const expected = phaserPixel(VIEW, seen.x, seen.y);
        expect(drawn.x).toBeCloseTo(expected.x, 2);
        expect(drawn.y).toBeCloseTo(expected.y, 2);
      }
    }
  });

  it('shows the floor below the plane, and what stands tall above it', () => {
    for (const space of spaces) {
      const at = (height: number) => seenAt(space, place(new Vector3(), space, 0, 100, height)).y;
      expect(at(0)).toBeGreaterThan(100);
      expect(at(space.plane)).toBeCloseTo(100, 9);
      expect(at(60)).toBeLessThan(100);
    }
  });

  it('turns a model so that it points along the aim on the screen', () => {
    for (const space of spaces) {
      for (let aim = -Math.PI; aim < Math.PI; aim += 0.2) {
        const yaw = yawOf(space, aim);
        // A model facing +z, turned by yaw about the vertical.
        const seen = Math.atan2(roomYOf(space, Math.cos(yaw)), Math.sin(yaw));
        expect(Math.cos(seen - aim)).toBeCloseTo(1, 9);
      }
    }
  });
});
