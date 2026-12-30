import { BufferAttribute, BufferGeometry, Mesh, ShaderMaterial } from 'three';
import type { Rect } from '../data/schemas';
import { depthOf, type Space } from './space';

/** Just over the floor and its shadows, and under every other mark: see fightMarks.ts. */
const HEIGHT = 0.3;

const VERTEX = `
attribute vec2 at, size;
attribute float strength;
varying vec2 vAt;
varying vec2 vSize;
varying float vStrength;
void main() {
  vAt = at;
  vSize = size;
  vStrength = strength;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.);
}`;

/** The same fall-off as the floor's own shade round what stands for good: see floor.ts. */
const FRAGMENT = `
varying vec2 vAt;
varying vec2 vSize;
varying float vStrength;
uniform float uReach, uDark;
void main() {
  float d = length(max(abs(vAt) - vSize, 0.));
  float shade = mix(1. - uDark, 1., smoothstep(0., uReach, d));
  // The tone mapping makes a dark floor darker still, by about its square.
  gl_FragColor = vec4(0., 0., 0., (1. - sqrt(shade)) * vStrength);
}`;

/**
 * The shade round the feet of the crates, in one draw call. The painted floor
 * has only that of what stands for good, since a crate may go.
 */
export class CrateShade {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly strength: BufferAttribute;

  constructor(rects: readonly Rect[], space: Space, reach: number, dark: number) {
    const corners = rects.length * 4;
    const position = new BufferAttribute(new Float32Array(corners * 3), 3);
    const at = new BufferAttribute(new Float32Array(corners * 2), 2);
    const size = new BufferAttribute(new Float32Array(corners * 2), 2);
    this.strength = new BufferAttribute(new Float32Array(corners).fill(1), 1);
    const index: number[] = [];
    rects.forEach(({ x, y, w, h }, i) => {
      const [cx, cy] = [x + w / 2, y + h / 2];
      for (const [k, [sx, sy]] of [
        [-1, -1],
        [-1, 1],
        [1, 1],
        [1, -1],
      ].entries()) {
        const corner = i * 4 + k;
        const [ax, ay] = [sx * (w / 2 + reach), sy * (h / 2 + reach)];
        position.setXYZ(corner, cx + ax, HEIGHT, depthOf(space, cy + ay));
        at.setXY(corner, ax, ay);
        size.setXY(corner, w / 2, h / 2);
      }
      index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    });
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', position);
    geometry.setAttribute('at', at);
    geometry.setAttribute('size', size);
    geometry.setAttribute('strength', this.strength);
    geometry.setIndex(index);
    const material = new ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: { uReach: { value: reach }, uDark: { value: dark } },
      transparent: true,
      depthWrite: false,
    });
    this.mesh = new Mesh(geometry, material);
    this.mesh.renderOrder = 0.3;
  }

  /** How much of one crate's shade is left: 1 while it stands. */
  set(crate: number, share: number): void {
    if (this.strength.getX(crate * 4) === share) return;
    for (let corner = crate * 4; corner < crate * 4 + 4; corner++)
      this.strength.setX(corner, share);
    this.strength.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
