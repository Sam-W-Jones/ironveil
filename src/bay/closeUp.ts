import { Box3, Group, Mesh, Vector3 } from 'three';
import { LoosePart } from '../models/loosePart';
import { animateParts } from '../models/motion';
import { DISPLAY_SWAY, PART_FORMS } from '../models/partForms';
import type { World } from '../sim/world';
import { looseOf } from '../stage/salvageActors';
import type { Box } from './bayView';
import { FOV, LOOK_AT, type Studio } from './studio';

/** How near the close-up hangs, as a share of the way to the mech. */
const NEARER = 0.72;
/** How much of its box a close-up may fill across, and up. As the reference page has them. */
const ACROSS = 0.98;
const UP = 0.94;
/** A part may reach this far in depth, as a share of its box's width. */
const DEEP = 1.45;
/** The turns it is measured at, as shares of the sway: it swings between the ends. */
const SWAYS = [-1, -0.5, 0, 0.5, 1];

const ray = new Vector3();
const ahead = new Vector3();
const here = new Vector3();
const range = new Box3();
const size = new Vector3();

/** Where the close-up is on the page, and of which part. */
export interface CloseUpReport {
  readonly partId: string;
  readonly box: Box;
}

/** How much room a part needs when it is hung: its reach across and up as it sways, and in depth, in model units. */
interface Reach {
  readonly across: number;
  readonly up: number;
  readonly deep: number;
}

/**
 * The part shown beside the bay's panel, hung in front of the camera over its
 * box on the page. It is scaled by width and height separately, as the
 * reference page does, so a long part or a tall one stays inside its box.
 */
export class CloseUp {
  readonly root = new Group();
  private part: { id: string; loose: LoosePart; reach: Reach } | null = null;

  /** The id of the part in the close-up, or null. */
  get shownId(): string | null {
    return this.part?.id ?? null;
  }

  /** Puts the part the panel shows in the close-up. */
  show({ content }: World, partId: string | null): void {
    if (this.part?.id === partId) return;
    this.part?.loose.dispose();
    const part = partId === null ? undefined : content.parts.get(partId);
    this.part = null;
    if (!part) return;
    const loose = new LoosePart(looseOf(part));
    this.root.add(loose.root);
    this.part = { id: part.id, loose, reach: this.measure(loose) };
  }

  /** Hangs it in front of the camera, over `box` on a page of this size. */
  hang(
    studio: Studio,
    box: Box,
    width: number,
    height: number,
    offline: boolean,
    time: number,
    dt: number,
  ): void {
    const { root: display } = this;
    display.visible = this.part !== null && box.width > 0 && box.height > 0;
    if (!this.part || !display.visible) return;
    const { camera } = studio;
    const { loose, reach } = this.part;
    const distance = camera.position.distanceTo(here.set(0, LOOK_AT, 0)) * NEARER;
    const x = ((box.x + box.width / 2) / width) * 2 - 1;
    const y = 1 - ((box.y + box.height / 2) / height) * 2;
    ray.set(x, y, 0.5).unproject(camera).sub(camera.position).normalize();
    camera.getWorldDirection(ahead);
    display.position.copy(camera.position).addScaledVector(ray, distance / ray.dot(ahead));
    const pixel = (2 * distance * Math.tan((FOV * Math.PI) / 360)) / height;
    const fit = Math.min(
      (box.width * ACROSS * pixel) / reach.across,
      (box.height * UP * pixel) / reach.up,
      ((box.width * pixel) / reach.deep) * DEEP,
    );
    display.scale.setScalar(fit);
    this.pose(loose, Math.sin(time * 0.55) * DISPLAY_SWAY);
    loose.skin.selected = offline ? 0 : 1;
    loose.skin.offline = offline ? 1 : 0;
    if (loose.part) animateParts(loose.part, time, dt, 0.5);
  }

  /** Where the part is on the page now, as a box in the page's pixels, or null while none is shown. Walks every vertex, so it is for the browser tests. */
  bounds(studio: Studio, width: number, height: number): CloseUpReport | null {
    if (!this.part || !this.root.visible) return null;
    this.root.updateMatrixWorld(true);
    let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
    this.root.traverseVisible((node) => {
      if (!(node instanceof Mesh)) return;
      const points = node.geometry.getAttribute('position');
      for (let i = 0; i < points.count; i++) {
        here.fromBufferAttribute(points, i).applyMatrix4(node.matrixWorld).project(studio.camera);
        const x = ((here.x + 1) / 2) * width;
        const y = ((1 - here.y) / 2) * height;
        [left, right] = [Math.min(left, x), Math.max(right, x)];
        [top, bottom] = [Math.min(top, y), Math.max(bottom, y)];
      }
    });
    const box = { x: left, y: top, width: right - left, height: bottom - top };
    return left > right ? null : { partId: this.part.id, box };
  }

  dispose(): void {
    this.part?.loose.dispose();
  }

  /** Turns it as the reference shows it, swayed by `sway` radians. */
  private pose({ root, choice }: LoosePart, sway: number): void {
    const { root: display } = this;
    if ('form' in choice) {
      const { tilt, yaw, roll, turn } = PART_FORMS[choice.form].display;
      display.rotation.set(tilt, 0, roll);
      root.rotation.set(turn, yaw + sway, 0, 'YXZ');
    } else {
      display.rotation.set(0.12, 0, 0);
      root.rotation.set(0, 0.55 + sway, 0);
    }
  }

  /**
   * How much room the part needs, at its biggest through the sway. Every side
   * is measured from the middle it turns about, since a turned part's own
   * middle is not quite there.
   */
  private measure(loose: LoosePart): Reach {
    const { root: display } = this;
    display.position.set(0, 0, 0);
    display.scale.setScalar(1);
    let [across, up] = [0, 0];
    for (const share of SWAYS) {
      this.pose(loose, share * DISPLAY_SWAY);
      display.updateMatrixWorld(true);
      range.setFromObject(display, true);
      across = Math.max(across, 2 * Math.max(-range.min.x, range.max.x));
      up = Math.max(up, 2 * Math.max(-range.min.y, range.max.y));
    }
    // Side on and square on, the part's own length, and how far it reaches in all.
    display.rotation.set(0, 0, 0);
    loose.root.rotation.set(0, 0, 0);
    display.updateMatrixWorld(true);
    const deep = range.setFromObject(display, true).getSize(size).length();
    return { across: Math.max(across, 0.1), up: Math.max(up, 0.1), deep: Math.max(deep, 0.1) };
  }
}
