import {
  BackSide,
  Color,
  Mesh,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  Vector4,
  type Camera,
} from 'three';
import type { Tuning } from '../config/tuning';

/** Which way things lie from the camera. It is all so far off that only that matters. */
export interface SkyView {
  /** How high the planet's edge stands ahead of `toward`, in degrees above level. */
  readonly edge: number;
  /** The way the sky is laid out, as a turn about the upright: the sun stands there, in degrees from +z toward +x. */
  readonly toward: number;
  /** How high the sun is over the planet's edge, in degrees. */
  readonly sun: number;
  /** How much of its glare is let through: something may stand before it. */
  readonly glare: number;
  /** How much of the edge's own light there is, where a little of it is all that shows: 1 if left out. */
  readonly lit?: number;
}

/** How much of the sky the planet takes: its radius as an angle, in degrees. */
const SIZE = 64;
const RAD = Math.PI / 180;

/** Everything outside, on one sphere round the camera: stars, the planet's dark face and its lit edge, and the sun. */
export class Sky {
  readonly mesh: Mesh<SphereGeometry, ShaderMaterial>;

  constructor() {
    const material = new ShaderMaterial({
      uniforms: {
        uDown: { value: new Vector3(0, -1, 0) },
        uSun: { value: new Vector3(0, 0, 1) },
        uSide: { value: new Vector3(1, 0, 0) },
        uSunColour: { value: new Color() },
        uStars: { value: 1 },
        uEdge: { value: 1 },
        uCloud: { value: 1 },
        uGlare: { value: 1 },
        uFold: { value: 0 },
        uTime: { value: 0 },
        uPort: { value: new Vector4(0, 0, 1, -2) },
      },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      side: BackSide,
      depthTest: false,
      depthWrite: false,
    });
    this.mesh = new Mesh(new SphereGeometry(100, 24, 16), material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -10;
  }

  /** The way to the sun, for the light it throws. */
  get sun(): Vector3 {
    return this.mesh.material.uniforms.uSun.value as Vector3;
  }

  place(
    { edge, toward, sun, glare, lit = 1 }: SkyView,
    camera: Camera,
    time: number,
    tuning: Tuning,
  ): void {
    const { launchWorld: world, launchLight: light } = tuning;
    this.mesh.position.copy(camera.position);
    const { uniforms } = this.mesh.material;
    const turn = toward * RAD;
    const raised = (degrees: number, out: Vector3): Vector3 =>
      out.set(
        Math.sin(turn) * Math.cos(degrees * RAD),
        Math.sin(degrees * RAD),
        Math.cos(turn) * Math.cos(degrees * RAD),
      );
    raised(edge - SIZE, uniforms.uDown.value as Vector3);
    raised(edge + sun, uniforms.uSun.value as Vector3);
    (uniforms.uSide.value as Vector3).set(Math.cos(turn), 0, -Math.sin(turn));
    (uniforms.uSunColour.value as Color).set(light.sunColour);
    uniforms.uStars.value = world.stars;
    uniforms.uEdge.value = world.edge * lit;
    uniforms.uCloud.value = world.cloud;
    uniforms.uGlare.value = world.glare * glare;
    uniforms.uFold.value = world.fold;
    uniforms.uTime.value = time;
  }

  /**
   * Shows it only through a round port of radius `r` with its middle at `z` straight ahead, `y` up: from inside
   * the ship no chink between two plates may let a star through. Without one, the whole sky shows.
   */
  through(
    port: { readonly y: number; readonly z: number; readonly r: number } | null,
    camera: Camera,
  ): void {
    const cone = this.mesh.material.uniforms.uPort.value as Vector4;
    if (!port) {
      cone.set(0, 0, 1, -2);
      return;
    }
    const { x, y, z } = camera.position;
    const far = Math.hypot(x, port.y - y, port.z - z);
    cone.set(-x / far, (port.y - y) / far, (port.z - z) / far, Math.cos(Math.atan(port.r / far)));
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

const VERTEX = `
varying vec3 vWay;
void main() {
  vWay = position;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.);
}`;

const FRAGMENT = `
uniform vec3 uDown, uSun, uSide, uSunColour;
uniform vec4 uPort;
uniform float uStars, uEdge, uCloud, uGlare, uFold, uTime;
varying vec3 vWay;
const float SIZE = ${(SIZE * RAD).toFixed(5)};

float hash(vec3 p) {
  p = fract(p * vec3(.1031, .1030, .0973));
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}
float noise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(
    mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}
float clouds(vec3 p) {
  float sum = 0., size = .5;
  for (int i = 0; i < 5; i++) {
    sum += noise(p) * size;
    p = p * 2.03 + 7.1;
    size *= .5;
  }
  return sum;
}
float stars(vec3 way) {
  vec3 p = way * 95.;
  vec3 cell = floor(p);
  float seed = hash(cell);
  if (seed < .955) return 0.;
  vec3 at = cell + .5 + .3 * (vec3(hash(cell + 3.), hash(cell + 5.), hash(cell + 9.)) - .5);
  float d = length(cross(p - at, way));
  float size = .07 + fwidth(p.x) * .7;
  return (1. - smoothstep(0., size, d)) * pow((seed - .955) / .045, 3.);
}
void main() {
  vec3 way = normalize(vWay);
  if (dot(way, uPort.xyz) < uPort.w) {
    gl_FragColor = vec4(0., 0., 0., 1.);
    return;
  }
  // How far above the planet's edge this is, in radians: below 0 is the planet.
  float over = acos(clamp(dot(way, uDown), -1., 1.)) - SIZE;
  float toSun = acos(clamp(dot(way, uSun), -1., 1.));
  // Along the edge, the light is where the sun is, and dies away to both sides.
  float near = exp(-toSun * toSun * 3.2);
  float wide = exp(-toSun * toSun * .9);
  vec3 light = vec3(0.);
  float soft = fwidth(over);
  float planet = 1. - smoothstep(-soft, soft, over);
  if (planet > 0.) {
    // Where the line of sight meets the ground, on a planet of radius 1.
    float far = 1. / sin(SIZE);
    float b = dot(way, uDown) * far;
    float reach = b - sqrt(max(0., b * b - far * far + 1.));
    vec3 ground = way * reach - uDown * far;
    float day = dot(ground, uSun);
    float cover = smoothstep(.4, .66, clouds(ground * 14. + vec3(0., 0., uTime * .002)));
    float bank = clouds(ground * 34. + 4.);
    cover *= .45 + .9 * bank;
    // Dusk creeps over the ground from the edge the sun is behind.
    float dusk = smoothstep(-.12, .2, day);
    vec3 land = vec3(.006, .009, .014) + vec3(.05, .055, .06) * dusk;
    vec3 cloud = mix(vec3(.05, .07, .1), vec3(.62, .42, .3), dusk) * (.34 + .66 * dusk);
    light = mix(land, cloud, cover * uCloud);
    // Haze thickens toward the edge.
    float haze = exp(over * 46.);
    light += (vec3(.05, .13, .27) * wide + vec3(.62, .3, .14) * near) * haze * uEdge * .5;
  }
  if (planet < 1.) {
    float up = max(over, 0.);
    vec3 air = vec3(1.4, .84, .52) * exp(-up * 230.) * near * 1.3
      + vec3(.2, .46, .95) * exp(-up * 95.) * (.2 + .8 * wide) * .7
      + vec3(.05, .12, .3) * exp(-up * 24.) * wide * .3;
    vec3 dark = vec3(.0035, .0045, .008);
    // One paler fold of the dark, tall and very far off.
    float along = dot(way, uSide) + .3 + .05 * sin(over * 5. + 1.);
    float pleat = .72 + .28 * sin(along * 95. + sin(over * 9.) * 1.3);
    float fold = smoothstep(.062, .02, abs(along)) * pleat;
    fold *= smoothstep(.035, .16, over) * smoothstep(.95, .4, over) * step(0., dot(way, uSun));
    dark += vec3(.72, .82, 1.) * fold * uFold;
    float lost = exp(-up * 26.) * wide;
    dark += vec3(.9, .95, 1.) * stars(way) * uStars * (1. - lost) * (1. - .75 * fold);
    light = mix(dark + air * uEdge, light, planet);
  }
  // The sun is behind the air at the planet's edge: its disc is cut by the ground.
  float disc = 1. - smoothstep(.0135, .0165, toSun);
  float glow = exp(-toSun * 46.) * 1.1 + exp(-toSun * 11.) * .3 + exp(-toSun * 3.6) * .07;
  float rays = .75 + .25 * noise(vec3(atan(way.y - uSun.y, dot(way - uSun, uSide)) * 7., 3., 1.));
  vec3 sun = uSunColour * (glow * rays + disc * 9. * (1. - planet));
  light += sun * uGlare;
  gl_FragColor = vec4(light, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
