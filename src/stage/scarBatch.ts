import {
  CustomBlending,
  DoubleSide,
  DstColorFactor,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  OneFactor,
  PlaneGeometry,
  ShaderMaterial,
  ZeroFactor,
  type Vector3,
} from 'three';
import { FRAGMENT, VERTEX } from './scarShader';

/** What one mark is, as the shader reads it. */
export interface ScarWrite {
  readonly at: Vector3;
  /** From its middle to two of its edges, lying on the floor. */
  readonly across: Vector3;
  readonly along: Vector3;
  /** What the floor is multiplied by, for a plate or a shard; and in `a`, a scorch's pale ring. */
  readonly tint: readonly [number, number, number, number];
  /** Its kind, a number to vary it by, how strong it is, and which of its shapes. */
  readonly shape: readonly [number, number, number, number];
  /** When it appears, when it starts to fade (any time later than now for never), and how long it takes to settle in. */
  readonly timing: readonly [number, number, number];
}

/** The time that never comes. */
export const NEVER = 1e9;

/**
 * Every mark that stays on the floor, in one draw. It multiplies the floor
 * under it by a factor, so it is lit as the floor is. Marks are written
 * once, and come and go by their own times in the shader, so a frame in which
 * nothing is added sends nothing.
 */
export class ScarBatch {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly lists: Record<
    'middle' | 'across' | 'along' | 'tint' | 'shape' | 'timing',
    InstancedBufferAttribute
  >;
  private used = 0;
  /** Whether nothing has been written since the last `clear`. */
  private blank = true;
  private from = Number.POSITIVE_INFINITY;
  private to = -1;

  /** `slots` is how many it can hold at once. */
  constructor(readonly slots: number) {
    const each = (size: number): InstancedBufferAttribute =>
      new InstancedBufferAttribute(new Float32Array(slots * size), size).setUsage(DynamicDrawUsage);
    this.lists = {
      middle: each(3),
      across: each(3),
      along: each(3),
      tint: each(4),
      shape: each(4),
      timing: each(3),
    };
    const plane = new PlaneGeometry(2, 2);
    const geometry = new InstancedBufferGeometry();
    geometry.setIndex(plane.getIndex());
    geometry.setAttribute('position', plane.getAttribute('position'));
    for (const [name, list] of Object.entries(this.lists)) geometry.setAttribute(name, list);
    geometry.instanceCount = 0;
    const material = new ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: { uNow: { value: 0 }, uFadeOut: { value: 1 } },
      transparent: true,
      depthWrite: false,
      // Seen from low down and near, it would fight with the floor it lies on.
      ...{ polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 },
      side: DoubleSide,
      // The floor under it times the mark's factor, and nothing added.
      blending: CustomBlending,
      blendSrc: DstColorFactor,
      blendDst: ZeroFactor,
      blendSrcAlpha: ZeroFactor,
      blendDstAlpha: OneFactor,
    });
    this.mesh = new Mesh(geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  /** Puts a mark in slot `i`, over whatever was there. */
  write(i: number, { at, across, along, tint, shape, timing }: ScarWrite): void {
    const { lists } = this;
    lists.middle.setXYZ(i, at.x, at.y, at.z);
    lists.across.setXYZ(i, across.x, across.y, across.z);
    lists.along.setXYZ(i, along.x, along.y, along.z);
    lists.tint.setXYZW(i, ...tint);
    lists.shape.setXYZW(i, ...shape);
    lists.timing.setXYZ(i, ...timing);
    this.touch(i);
  }

  /** Sets the time slot `i` starts to fade. */
  fadeAt(i: number, time: number): void {
    this.lists.timing.setY(i, time);
    this.touch(i);
  }

  /** Empties every slot. */
  clear(): void {
    this.blank = true;
    // What was written stays in the buffer, so it is set to begin at a time that never comes.
    for (let i = 0; i < this.used; i++) this.lists.timing.setXYZ(i, NEVER, NEVER, 0);
    if (this.used > 0) {
      this.from = Math.min(this.from, 0);
      this.to = Math.max(this.to, this.used - 1);
    }
  }

  /**
   * Sets the clock the marks go by, and how long the fading ones take, and
   * sends what changed. With `warm`, it is drawn once even if empty, so that
   * the graphics build its shader before any mark needs it.
   */
  flush(now: number, fadeOut: number, warm = false): void {
    const { uniforms } = this.mesh.material;
    uniforms.uNow.value = now;
    uniforms.uFadeOut.value = Math.max(1e-3, fadeOut);
    this.mesh.geometry.instanceCount = Math.max(this.used, warm ? 1 : 0);
    this.mesh.visible = !this.blank || warm;
    if (this.to < this.from) return;
    for (const list of Object.values(this.lists)) {
      // Added to what the last draw has not sent: a frame that is not drawn must lose nothing.
      list.addUpdateRange(this.from * list.itemSize, (this.to - this.from + 1) * list.itemSize);
      list.needsUpdate = true;
    }
    this.from = Number.POSITIVE_INFINITY;
    this.to = -1;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }

  private touch(i: number): void {
    this.blank = false;
    this.used = Math.max(this.used, i + 1);
    this.from = Math.min(this.from, i);
    this.to = Math.max(this.to, i);
  }
}
