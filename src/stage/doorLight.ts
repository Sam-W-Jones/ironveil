import {
  AdditiveBlending,
  Color,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  type ColorRepresentation,
} from 'three';
import type { Rect } from '../data/schemas';
import type { Side } from '../sim/map';
import { depthOf, type Space } from './space';

/** Just over the floor and the shadows on it. */
const HEIGHT = 0.5;

/** How far round to turn the light so that it runs out through each wall. */
const TURN: Readonly<Record<Side, number>> = {
  north: 0,
  east: -Math.PI / 2,
  south: Math.PI,
  west: Math.PI / 2,
};

const VERTEX = `
varying vec2 vAt;
void main() {
  vAt = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}`;

/** Arrows running out through the door, over a glow that is strongest at the way out. */
const FRAGMENT = `
varying vec2 vAt;
uniform vec3 uColour;
uniform float uStrength, uTime, uAspect;
void main() {
  float across = abs(vAt.x - .5) * 2.;
  float side = 1. - smoothstep(.72, 1., across);
  float run = vAt.y * 2.4 + across * .42 * uAspect - uTime * .9;
  float cut = fract(run);
  float arrow = smoothstep(0., .08, cut) * (1. - smoothstep(.2, .3, cut));
  float ends = smoothstep(0., .25, vAt.y) * (1. - smoothstep(.8, 1., vAt.y));
  float glow = .16 * vAt.y * vAt.y + .05;
  float light = (arrow * .55 * (1. - smoothstep(.5, .62, across)) + glow) * side * ends;
  gl_FragColor = vec4(uColour * light * uStrength, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** The light on the floor of an open doorway, which says "this way out". */
export class DoorLight {
  readonly mesh: Mesh<PlaneGeometry, ShaderMaterial>;

  /** Covers the door's strip of floor and the doorway behind it. */
  constructor(zone: Rect, doorway: Rect, side: Side, space: Space) {
    const x = Math.min(zone.x, doorway.x);
    const y = Math.min(zone.y, doorway.y);
    const w = Math.max(zone.x + zone.w, doorway.x + doorway.w) - x;
    const h = depthOf(space, Math.max(zone.y + zone.h, doorway.y + doorway.h) - y);
    const alongX = side === 'north' || side === 'south';
    const [length, depth] = alongX ? [w, h] : [h, w];
    const geometry = new PlaneGeometry(length, depth).rotateX(-Math.PI / 2);
    const material = new ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: {
        uColour: { value: new Color() },
        uStrength: { value: 0 },
        uTime: { value: 0 },
        uAspect: { value: length / depth },
      },
      blending: AdditiveBlending,
      depthWrite: false,
    });
    this.mesh = new Mesh(geometry, material);
    this.mesh.rotation.y = TURN[side];
    this.mesh.position.set(x + w / 2, HEIGHT, depthOf(space, y) + h / 2);
    this.mesh.renderOrder = 1;
  }

  show(colour: ColorRepresentation, strength: number, time: number): void {
    this.mesh.visible = strength > 0.01;
    const { uColour, uStrength, uTime } = this.mesh.material.uniforms;
    (uColour!.value as Color).set(colour);
    uStrength!.value = strength;
    uTime!.value = time;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
