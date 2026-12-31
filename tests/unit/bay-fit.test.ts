import { Box3, BoxGeometry, Group, Mesh, PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { bulkOf, standOff } from '../../src/bay/bayFit';
import type { Box } from '../../src/bay/bayView';
import { FOV, LOOK_AT, shownBy } from '../../src/bay/studio';
import { loadBuiltInContent } from '../../src/data/content';
import { Mech } from '../../src/models/mech';
import type { Build } from '../../src/sim/build';
import { wearOf } from '../../src/stage/wear';

/** Whether your mech stays between the bay's words, whatever it wears and whichever way it is turned. */

const content = loadBuiltInContent();
const { slots: start } = content.builds.get('start')!;
const mechOf = (build: Build): Group =>
  new Mech(wearOf(build, content), { shadow: false, decals: false }).rig.root;

/** The page's box for the mech, as bay.css lays it out. */
function boxOn(width: number, height: number): Box {
  const u = Math.min(width / 1672, height / 941);
  const [left, right] = [Math.max(u * 410, 262), Math.max(u * 430, 290)];
  const under = height <= 680 ? 96 : Math.max(u * 150, 104);
  const y = height * 0.05;
  return { x: left, y, width: width - left - right, height: height - y - under };
}

/** How far a mech goes past the sides of its box and over its top as it turns right round, in pixels: 0 or less when it is all inside. */
function spills(root: Group, width: number, height: number): { side: number; top: number } {
  const box = boxOn(width, height);
  const off = standOff(bulkOf(root), box, height);
  const camera = new PerspectiveCamera(FOV, width / height, 0.5, 160);
  const far = (off * shownBy(box, height)) / 2 / Math.tan((FOV * Math.PI) / 360);
  camera.position.set(0, LOOK_AT * off, far);
  const at = new Vector3();
  let [side, top] = [-Infinity, -Infinity];
  for (let turn = 0; turn < 12; turn++) {
    root.rotation.y = (turn * Math.PI) / 6;
    root.updateMatrixWorld(true);
    camera.updateMatrixWorld();
    root.traverse((node) => {
      if (!(node instanceof Mesh)) return;
      const places = (node as Mesh).geometry.getAttribute('position');
      for (let i = 0; i < places.count; i += 3) {
        at.fromBufferAttribute(places, i).applyMatrix4(node.matrixWorld).project(camera);
        side = Math.max(side, (Math.abs(at.x) * width) / 2 - box.width / 2);
        // The box's middle is the middle of what the camera sees.
        top = Math.max(top, (at.y * height) / 2 - box.height / 2);
      }
    });
  }
  return { side, top };
}

const ODD: Readonly<Record<string, Partial<Build>>> = {
  'long arms on wide legs': {
    ...{ core: 'overclocked-core', legs: 'siege-legs' },
    ...{ leftArm: 'shock-maul', rightArm: 'charge-lance', back: 'missile-rack' },
  },
  'long guns on tracks': {
    ...{ core: 'overclocked-core', legs: 'crawler-legs' },
    ...{ leftArm: 'rotary-cannon', rightArm: 'siege-mortar', back: 'capacitor-bank' },
  },
  'parts on both shoulders': {
    ...{ core: 'unison-frame', legs: 'quad-legs', leftArm: 'sinkhole' },
    ...{ rightArm: 'opposite-number', head: 'exchange', back: 'aegis-projector' },
  },
};

describe('your mech in the bay', () => {
  it.each(Object.keys(ODD))('is all between the words as it turns: %s', (name) => {
    const root = mechOf({ ...start, ...ODD[name] });
    for (const [width, height] of [
      [960, 540],
      [1280, 720],
      [1920, 1080],
    ] as const) {
      const { side, top } = spills(root, width, height);
      // A tip that comes nearer the lens as it turns past may touch the margin beside the words.
      expect(side, `${width}`).toBeLessThan(width * 0.012);
      // The hint along the top is under the first 7% of the box's height.
      expect(top, `${width}`).toBeLessThan(-0.05 * height);
    }
  });

  it('is as near as it was in the usual build', () => {
    const bulk = bulkOf(mechOf({ ...start }));
    expect(standOff(bulk, boxOn(960, 540), 540)).toBe(1);
    expect(standOff(bulk, boxOn(1920, 1080), 1080)).toBe(1);
  });

  it('measures what it is given', () => {
    const root = new Group();
    const mesh = new Mesh(new BoxGeometry(6, 8, 0.001));
    mesh.position.y = 4;
    root.add(mesh);
    const { top, reach } = bulkOf(root);
    expect(reach).toBeCloseTo(3, 2);
    // Turned to the front it is nearer the lens, and seems a little higher than it is.
    expect(top).toBeGreaterThan(new Box3().setFromObject(root).max.y);
    expect(top).toBeLessThan(8.5);
  });
});
