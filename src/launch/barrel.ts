import {
  Color,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  ShaderMaterial,
} from 'three';
import type { Tuning } from '../config/tuning';
import { shock, span } from './curve';
import { BARREL, barrelLength } from './railKits';
import { RINGS, type Cues } from './timeline';

/** Where a ring stands along the barrel. */
export const ringZ = (i: number): number => BARREL.first + i * BARREL.step;
/** Where the barrel ends. */
export const MOUTH = ringZ(RINGS - 1) + BARREL.step / 2 + 2;

/** What the rings do at a moment. */
export interface RingState {
  /** How bright each is: 1 for lit. */
  readonly lit: Float32Array;
}

/**
 * Works out how bright each ring is at `ms`. `dead` is one that never lights,
 * or -1. A ring the mech has gone through burns out behind it, and one just
 * ahead of it flares.
 */
export function ringsAt(
  out: Float32Array,
  ms: number,
  cues: Cues,
  dead: number,
  look: Tuning['launchLight'],
): Float32Array {
  const { rings, fire, doors, beat } = cues;
  // All are a little awake from when the doors part, or the sky at the barrel's end would hang in the dark by itself.
  const idle = look.ringIdle * span(ms, doors - beat, doors + beat);
  for (let i = 0; i < RINGS; i++) {
    const at = rings[i];
    const flare = look.ringCatch * look.flash * shock(ms, at, look.ringCatchMs, 14);
    const caught = ms < at ? idle : Math.max(idle, span(ms, at, at + 26)) + flare;
    const spent = 1 - 0.55 * span(ms, fire + 60 + i * 8, fire + 420 + i * 8);
    out[i] = i === dead ? 0 : caught * spent;
  }
  return out;
}

/** How far the haze in the barrel is lit, from 0 to 1: it comes up as the rings do, and quicker at first. */
export const hazeLit = (lit: ArrayLike<number>): number =>
  Math.sqrt(Array.from(lit).reduce((sum, one) => sum + Math.min(1, one), 0) / lit.length);

/** The barrel ahead of the breech: one length of it drawn many times, lit by its own rings and nothing else. */
export class Barrel {
  readonly mesh: InstancedMesh;
  readonly lit = new Float32Array(RINGS);
  private readonly material: ShaderMaterial;
  private readonly glow: InstancedBufferAttribute;

  constructor() {
    const { geometry } = barrelLength();
    this.glow = new InstancedBufferAttribute(new Float32Array(RINGS * 4), 4).setUsage(
      DynamicDrawUsage,
    );
    geometry.setAttribute('glow', this.glow);
    this.material = new ShaderMaterial({
      uniforms: {
        uRing: { value: new Color() },
        uBar: { value: 1 },
        uWalls: { value: 1 },
        uFire: { value: 0 },
        uHaze: { value: 0 },
        uHazeAt: { value: 0 },
        uFireAt: { value: 0 },
        uLamp: { value: new Color() },
      },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
    });
    this.mesh = new InstancedMesh(geometry, this.material, RINGS);
    this.mesh.frustumCulled = false;
    const place = new Matrix4();
    for (let i = 0; i < RINGS; i++) this.mesh.setMatrixAt(i, place.makeTranslation(0, 0, ringZ(i)));
  }

  /** Lights it as `lit` says, and by the mech's own fire at `fireZ`. */
  light(fire: number, fireZ: number, look: Tuning['launchLight']): void {
    const { lit, glow } = this;
    for (let i = 0; i < RINGS; i++) {
      glow.setXYZW(i, lit[i], lit[i - 1] ?? 0, lit[i + 1] ?? 0, i === 0 ? 1 : i === 1 ? 0.16 : 0);
    }
    glow.needsUpdate = true;
    const { uniforms } = this.material;
    uniforms.uRing.value.set(look.ringColour);
    const kept = fire > 0 ? look.barAfter : 1;
    uniforms.uBar.value = look.ringBar * kept;
    uniforms.uWalls.value = look.ringOnWalls * kept;
    uniforms.uHaze.value = look.haze;
    // Its haze has no light of its own: with no ring lit, the barrel is dark from end to end.
    uniforms.uHazeAt.value = look.hazeLevel * (fire > 0 ? 1 : hazeLit(lit));
    uniforms.uFire.value = fire;
    uniforms.uFireAt.value = fireZ;
    uniforms.uLamp.value.set(look.lampColour);
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.material.dispose();
    this.mesh.dispose();
  }
}

const VERTEX = `
attribute float shade, role;
attribute vec4 glow;
varying vec3 vAt, vNormal2, vWorld, vEye;
varying float vShade, vRole;
varying vec4 vGlow;
void main() {
  vAt = position;
  vNormal2 = normal;
  vShade = shade;
  vRole = role;
  vGlow = glow;
  vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.);
  vWorld = world.xyz;
  vEye = cameraPosition - world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

// The bars of a ring all but touch, so a ring lights a point as a band round
// the wall does: by how far along the barrel it is, and which way the point faces.
const FRAGMENT = `
uniform vec3 uRing, uLamp;
uniform float uBar, uWalls, uFire, uFireAt, uHaze, uHazeAt;
varying vec3 vAt, vNormal2, vWorld, vEye;
varying float vShade, vRole;
varying vec4 vGlow;
const float AXIS = ${BARREL.axis.toFixed(2)};
const float RADIUS = ${(BARREL.radius - 1.6).toFixed(2)};
const float STEP = ${BARREL.step.toFixed(1)};
float from(float dz, vec3 n, vec3 inward, vec3 eye, float shine) {
  float across = max(.5, RADIUS - length(vAt.xy - vec2(0., AXIS)) * .55);
  vec3 way = vec3(inward.xy * across, dz);
  float far = length(way);
  way /= far;
  float face = max(0., dot(n, way) * .8 + .2);
  float spark = pow(max(0., dot(reflect(-eye, n), way)), 18.) * shine;
  return (face + spark * 2.2) / (1. + far * far * .045);
}
void main() {
  vec3 n = normalize(vNormal2);
  vec3 eye = normalize(vEye);
  vec2 out2 = vAt.xy - vec2(0., AXIS);
  vec3 inward = vec3(-out2 / max(.01, length(out2)), 0.);
  float metal = step(4.5, vRole) * step(vRole, 5.5);
  float dark = step(.5, vRole) * step(vRole, 1.5);
  float base = mix(mix(.17, .05, dark), .3, metal) * vShade;
  float shine = mix(.35, 1.4, metal);
  float light = from(-vAt.z, n, inward, eye, shine) * vGlow.x
    + from(-STEP - vAt.z, n, inward, eye, shine) * vGlow.y
    + from(STEP - vAt.z, n, inward, eye, shine) * vGlow.z;
  vec3 colour = uRing * light * base * uWalls * 6.;
  // The breech's lamps reach a little way in.
  colour += uLamp * base * vGlow.w * smoothstep(8., -8., vAt.z) * max(0., .4 - n.z) * .22;
  float gap = vWorld.z - uFireAt;
  vec3 to = normalize(vec3(vec2(0., AXIS) - vWorld.xy, -gap * .6));
  colour += vec3(1., .4, .12) * base * uFire * max(0., dot(n, to) * .7 + .3) * 3. / (1. + gap * gap * .012);
  if (vRole > 5.5 && vRole < 6.5) colour = uRing * uBar * vGlow.x + uRing * .04;
  colour = mix(colour, uRing * uHazeAt, 1. - exp(-length(vEye) * uHaze));
  gl_FragColor = vec4(colour, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
