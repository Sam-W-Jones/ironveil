import {
  BackSide,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  type Camera,
} from 'three';
import type { Tuning } from '../../config/tuning';
import { smooth, span } from '../curve';
import { NOISE } from '../noise';
import type { Cues } from '../timeline';
import { SINKS } from './path';

/** One layer of cloud: when it goes by the mech, in beats from when the cloud begins, and how thick it is. */
interface Layer {
  readonly at: number;
  readonly thick: number;
}

/** Thin wisps well above it, then closer and closer and thicker, and a few rags hanging under it. */
const LAYERS: readonly Layer[] = [
  { at: -2.3, thick: 0.13 },
  { at: -1.8, thick: 0.2 },
  { at: -1.35, thick: 0.28 },
  { at: -0.95, thick: 0.36 },
  { at: -0.6, thick: 0.45 },
  { at: -0.28, thick: 0.55 },
  { at: 0.02, thick: 0.66 },
  { at: 0.3, thick: 0.8 },
  { at: 0.56, thick: 0.95 },
  { at: 0.82, thick: 1.1 },
];
/** ...the rags, from when it is out. */
const RAGS: readonly Layer[] = [
  { at: 0.15, thick: 0.6 },
  { at: 0.45, thick: 0.4 },
  { at: 0.8, thick: 0.24 },
];
/** How far below it a layer is first seen. */
const FAR = 460;

/** How wide a layer is, each way. */
const WIDE = 1500;

/** The cloud it falls through: flat layers one under another, each at its own distance, and then grey all round. */
export class Clouds {
  readonly root = new Group();
  private readonly layers: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly grey: Mesh<SphereGeometry, ShaderMaterial>;
  private readonly place: InstancedBufferAttribute;

  constructor() {
    const most = LAYERS.length + RAGS.length;
    this.place = new InstancedBufferAttribute(new Float32Array(most * 3), 3).setUsage(
      DynamicDrawUsage,
    );
    const plane = new PlaneGeometry(WIDE * 2, WIDE * 2).rotateX(-Math.PI / 2);
    const geometry = new InstancedBufferGeometry();
    geometry.setIndex(plane.getIndex());
    geometry.setAttribute('position', plane.getAttribute('position'));
    geometry.setAttribute('place', this.place);
    const uniforms = { uColour: { value: new Color() }, uTime: { value: 0 } };
    this.layers = new Mesh(
      geometry,
      new ShaderMaterial({
        uniforms,
        vertexShader: LAYER_VERTEX,
        fragmentShader: LAYER_FRAGMENT,
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
      }),
    );
    this.layers.renderOrder = 3;
    this.grey = new Mesh(
      new SphereGeometry(40, 20, 14),
      new ShaderMaterial({
        uniforms: { ...uniforms, uThick: { value: 0 }, uDown: { value: new Vector3(0, -1, 0) } },
        vertexShader: GREY_VERTEX,
        fragmentShader: GREY_FRAGMENT,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        side: BackSide,
      }),
    );
    this.grey.renderOrder = 8;
    for (const mesh of [this.layers, this.grey]) {
      mesh.frustumCulled = false;
      this.root.add(mesh);
    }
  }

  /** Puts every layer where it is at `ms`, about a mech that hangs at `at`. */
  pose(ms: number, cues: Cues, at: Vector3, camera: Camera, { launchFall: look }: Tuning): void {
    const { beat, cloud, clear } = cues;
    const { place } = this;
    let count = 0;
    const add = (layers: readonly Layer[], from: number): void => {
      // The lowest first: each is drawn over those behind it.
      for (let i = layers.length - 1; i >= 0; i--) {
        const y = SINKS * ((ms - from) / beat - layers[i].at);
        if (y < -FAR || y > 60) continue;
        place.setXYZ(count, y, layers[i].thick * look.cloud, i * 3.7 + (from === clear ? 40 : 0));
        count += 1;
      }
    };
    // Those under it are not there until it is out: from above, they would lie in what is still the planet.
    if (ms < clear - beat * 0.2) add(LAYERS, cloud);
    else add(RAGS, clear);
    place.needsUpdate = true;
    this.layers.geometry.instanceCount = count;
    this.layers.visible = count > 0;
    this.layers.position.copy(at);
    const { uColour, uTime } = this.layers.material.uniforms;
    (uColour.value as Color).set(look.cloudColour);
    uTime.value = ms / beat;
    const thick = greyAt(ms, cues);
    this.grey.visible = thick > 0.002;
    this.grey.position.copy(camera.position);
    this.grey.material.uniforms.uThick.value = thick;
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const mesh of [this.layers, this.grey]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }
}

/** How much of the picture is grey: all of it for no more than a moment, in the thick of the cloud. */
export const greyAt = (ms: number, { cloud, clear, beat }: Cues): number =>
  smooth(span(ms, cloud + beat * 0.45, clear - beat * 0.5)) *
  (1 - smooth(span(ms, clear - beat * 0.3, clear + beat * 0.3)));

const LAYER_VERTEX = `
attribute vec3 place;
varying vec3 vAt;
varying vec2 vLook;
varying float vFar;
varying vec3 vTo;
void main() {
  vec3 at = position + vec3(0., place.x, 0.);
  vAt = vec3(position.xz, place.z);
  vec4 world = modelMatrix * vec4(at, 1.);
  vFar = -place.x;
  vTo = world.xyz - cameraPosition;
  vLook = vec2(place.y, 0.);
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

const LAYER_FRAGMENT = `
uniform vec3 uColour;
varying vec3 vAt;
varying vec2 vLook;
varying float vFar;
varying vec3 vTo;
${NOISE}
float heap(vec2 p, float px) {
  float sum = 0., size = .5, f = .0062;
  for (int i = 0; i < 6; i++) {
    float seen = 1. - smoothstep(.3, .9, px * f);
    if (seen <= 0.) break;
    sum += (noise(vec3(p * f, vAt.z + float(i) * 3.1)) - .5) * size * seen;
    f *= 2.3;
    size *= .56;
  }
  return sum * 1.5 + .5;
}
void main() {
  float px = max(length(dFdx(vAt.xy)), length(dFdy(vAt.xy)));
  float n = heap(vAt.xy, px);
  float thick = vLook.x;
  // It comes out of the distance, and is gone again before it is flat against the lens.
  float seen = smoothstep(${FAR}., 210., vFar) * smoothstep(-46., -16., vFar) * smoothstep(9., 70., length(vTo));
  float body = smoothstep(.6 - thick * .34, .74 - thick * .26, n);
  float alpha = clamp(body * (.5 + thick * .5), 0., 1.) * seen;
  if (alpha < .004) discard;
  // A little light from above on what stands out of it.
  float up = heap(vAt.xy + vec2(3., 7.), px) - n;
  float shape = clamp(.3 + 1.1 * n * n - up * 2.4, .12, 1.25);
  // The highest of them still have the last of the sun on them, and those below have none.
  float lit = (1. - smoothstep(.15, .7, thick)) * step(vAt.z, 39.);
  vec3 light = mix(uColour * shape, vec3(.24, .14, .1) * shape * shape + uColour * .35, lit);
  gl_FragColor = vec4(light, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const GREY_VERTEX = `
varying vec3 vWay;
void main() {
  vWay = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}`;

const GREY_FRAGMENT = `
uniform vec3 uColour, uDown;
uniform float uThick, uTime;
varying vec3 vWay;
${NOISE}
void main() {
  vec3 way = normalize(vWay);
  // It streams up past, out of the point it falls to: rags of it, long along their way.
  float off = acos(clamp(dot(way, uDown), -1., 1.));
  float turn = atan(way.x, way.z);
  float along = log(max(.02, off)) * 1.3 - uTime * 2.1;
  float n = noise(vec3(sin(turn) * 2.6, cos(turn) * 2.6, along));
  float m = noise(vec3(sin(turn) * 6.5, cos(turn) * 6.5, along * 2.1 + 9.));
  float body = .8 + .34 * n + .16 * m;
  // Thin enough here and there, at its edges, to see it is moving; and the same grey all over in the middle.
  float alpha = clamp(uThick * (.93 + .09 * n) + (uThick * (1. - uThick)) * (n * 1.5 + m - 1.2), 0., .985);
  gl_FragColor = vec4(uColour * body * .86, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
