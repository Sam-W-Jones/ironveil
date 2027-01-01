import { BackSide, Color, Mesh, ShaderMaterial, SphereGeometry, type Vector3 } from 'three';
import type { Tuning } from '../../config/tuning';
import { NOISE } from '../../launch/noise';

/** How far off it is, in stage pixels: beyond any wall, and nearer than the scenes' camera sees. */
const FAR = 1800;

const VERTEX = `
varying vec3 vWay;
void main() {
  vWay = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}`;

const FRAGMENT = `
varying vec3 vWay;
uniform vec3 uHaze, uLit;
uniform float uSeen, uLamps, uTurn;
${NOISE}
// One row of lamps far off: how many there are round it, how high they reach, and how many cells have one.
vec3 row(float turn, float high, float n, float reach, float some, float own) {
  vec2 p = vec2(turn * n, high / reach * 5.);
  vec2 cell = floor(p);
  float there = step(1. - some * (1. - cell.y / 5.), hash(vec3(cell, own))) * step(0., cell.y) * step(cell.y, 4.);
  vec2 off = fract(p) - .5 - (vec2(hash(vec3(cell, own + 3.)), hash(vec3(cell, own + 5.))) - .5) * .5;
  off.x *= 6.2832 / n;
  off.y *= reach / 5.;
  float warm = hash(vec3(cell, own + 7.));
  vec3 colour = warm > .86 ? vec3(.65, .85, 1.) : mix(vec3(1., .5, .2), vec3(1., .78, .5), warm);
  return colour * there * (.3 + .7 * hash(vec3(cell, own + 9.))) * exp(-dot(off, off) * 160000.);
}
void main() {
  vec3 way = normalize(vWay);
  float turn = fract(atan(way.x, way.z) / 6.2832 + uTurn);
  float up = max(way.y, 0.);
  // The town throws light up under the cloud: patches of it, low along the horizon.
  float lit = smoothstep(-.4, 1.2, sin(turn * 12.57 + 2.2) * .8 + sin(turn * 31.4 + 1.) * .35 + .2);
  float low = exp(-up * 6.);
  // The cloud lies over everything, in broad folds that close up with distance.
  vec2 over = way.xz / (up + .16);
  float folds = noise(vec3(over * 1.3, 1.)) * .65 + noise(vec3(over * 3.1, 2.)) * .35;
  vec3 light = uHaze * (.3 + .4 * low) * (.35 + 1.3 * folds);
  light += uLit * lit * low * (.3 + .5 * low) * (.7 + .6 * folds);
  // What stands along the horizon is only a darker edge, with its lamps.
  float roofs = .012 + .05 * noise(vec3(turn * 90., 0., 4.)) * noise(vec3(turn * 21., 0., 6.));
  light *= mix(.45, 1., smoothstep(roofs, roofs + .004, way.y));
  light += (row(turn, way.y - .002, 420., .05, .3, 1.) + row(turn, way.y - .002, 260., .09, .16, 2.)) * uLamps;
  gl_FragColor = vec4(light * uSeen, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** The night outside, over the walls: cloud lit from under it by a town, and that town's lamps. It is what the launch fell through. */
export class Night {
  readonly mesh: Mesh<SphereGeometry, ShaderMaterial>;

  /** `at` is the middle of it, on the stage, and `turn` how far round it lies this time, from 0 to 1. */
  constructor(at: Vector3, turn: number) {
    const uniforms = {
      uHaze: { value: new Color() },
      uLit: { value: new Color() },
      uSeen: { value: 0 },
      uLamps: { value: 1 },
      uTurn: { value: turn },
    };
    const material = new ShaderMaterial({
      ...{ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms },
      ...{ side: BackSide, depthWrite: false },
    });
    this.mesh = new Mesh(new SphereGeometry(FAR, 48, 24), material);
    this.mesh.position.copy(at);
    // It is behind everything, and drawn before it.
    this.mesh.renderOrder = -1000;
    this.mesh.frustumCulled = false;
  }

  /** `seen` of it, from 0 to 1: none is left once the camera is back over the fight. */
  pose(seen: number, { launchFall, sceneNight }: Tuning): void {
    const { mesh } = this;
    mesh.visible = seen > 0;
    const { uHaze, uLit, uSeen, uLamps } = mesh.material.uniforms as Record<
      'uHaze' | 'uLit',
      { value: Color }
    > &
      Record<'uSeen' | 'uLamps', { value: number }>;
    uHaze.value.set(launchFall.hazeColour);
    uLit.value.set(launchFall.hazeLit);
    uSeen.value = seen * sceneNight.light;
    uLamps.value = sceneNight.lamps;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
