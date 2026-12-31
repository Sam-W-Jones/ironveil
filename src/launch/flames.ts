import {
  AdditiveBlending,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  Vector3,
  type Object3D,
} from 'three';
import type { Tuning } from '../config/tuning';
import { SIDE_SIGN, SIDES } from '../models/motion';
import type { Plume } from './plume';
import type { Rider } from './rider';

/**
 * The launch's own thrusters. This file is all there is of them: `jetsOf`
 * says where they sit on a mech, and `Flames` draws them. To give the launch
 * a mech's real thrusters in their place, change `jetsOf` alone.
 */

/** One jet: the piece that carries it, where it leaves that piece and which way, in the piece's own space. */
export interface Jet {
  readonly on: Object3D;
  readonly at: Vector3;
  readonly way: Vector3;
  /** How wide it is at the nozzle, in model units. */
  readonly size: number;
  /** Which side of it this one is on, for those that push it round. */
  readonly side?: 1 | -1;
}

/** The jets of a mech: its back part's own nozzles, two at its back, and its calves and its soles. */
export function jetsOf({ mech, biped }: Rider): Jet[] {
  const { nodes, mounts } = mech.rig;
  const jets: Jet[] = (mech.parts.back?.nozzles ?? []).map(({ node, at, direction, size }) => ({
    on: node,
    at,
    way: direction,
    size: Math.max(0.3, size),
  }));
  const back = mounts.back;
  for (const side of [1, -1] as const) {
    jets.push({
      on: back,
      at: new Vector3(side * 0.55, -0.55, -0.35),
      way: new Vector3(side * 0.08, -0.72, -0.7).normalize(),
      size: 0.42,
      side,
    });
  }
  if (biped) {
    for (const side of SIDES) {
      const [shin, foot] =
        side === 'left' ? [nodes.leftShin, nodes.leftFoot] : [nodes.rightShin, nodes.rightFoot];
      jets.push({
        on: shin,
        at: new Vector3(0, -0.9, -0.6),
        way: new Vector3(0, -0.92, -0.38).normalize(),
        size: 0.3,
        side: SIDE_SIGN[side],
      });
      jets.push({ on: foot, at: new Vector3(0, -0.5, 0), way: new Vector3(0, -1, 0), size: 0.4 });
    }
  } else {
    for (const side of [1, -1] as const) {
      jets.push({
        on: nodes.pelvis,
        at: new Vector3(side * 0.7, -1.1, -0.5),
        way: new Vector3(0, -0.95, -0.3).normalize(),
        size: 0.46,
        side,
      });
    }
  }
  return jets;
}

/** The most there is room for, the one long flame with them. */
export const MOST = 24;
/** What marks the one long flame among the jets, in place of a jet's own number. */
const PLUME = -1;

/** How a jet burns at a moment. */
export interface Burn {
  /** How hard all of them burn: 1 is full thrust. */
  readonly thrust: number;
  /** Which side's jets push it round, and how hard: 1 is all of its left. */
  readonly push: number;
  /** The picture's own time in seconds, for the flicker. */
  readonly time: number;
  /** The one long flame behind it, or null for none. */
  readonly plume?: Plume | null;
}

/** How hard a jet burns to push it round, beside full thrust. */
const PUSHES = 0.55;

const at = new Vector3();
const way = new Vector3();

/** How far a flame's length is from its usual one: jet `i`'s own slow breath. Under two a second, no eye is troubled by it. */
export const breath = (time: number, i: number, { flicker, flickerHz }: Tuning['launchFlame']) =>
  1 + flicker * Math.sin(time * flickerHz * Math.PI * 2 + i * 2.7);

/** The flames themselves: each a flat blade of light that turns to face the camera about its own length. */
export class Flames {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly root: InstancedBufferAttribute;
  private readonly reach: InstancedBufferAttribute;
  private readonly look: InstancedBufferAttribute;

  constructor(private readonly jets: readonly Jet[]) {
    const each = (size: number): InstancedBufferAttribute =>
      new InstancedBufferAttribute(new Float32Array(MOST * size), size).setUsage(DynamicDrawUsage);
    this.root = each(3);
    this.reach = each(3);
    this.look = each(3);
    const plane = new PlaneGeometry(2, 1).translate(0, 0.5, 0);
    const geometry = new InstancedBufferGeometry();
    geometry.setIndex(plane.getIndex());
    geometry.setAttribute('position', plane.getAttribute('position'));
    geometry.setAttribute('root', this.root);
    geometry.setAttribute('reach', this.reach);
    geometry.setAttribute('look', this.look);
    geometry.instanceCount = 0;
    const material = new ShaderMaterial({
      uniforms: {
        uFlame: { value: new Color() },
        uHeart: { value: new Color() },
        uTime: { value: 0 },
      },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      blending: AdditiveBlending,
    });
    this.mesh = new Mesh(geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
  }

  /** Draws them as they burn. The mech's matrices must be up to date. */
  burn({ thrust, push, time, plume }: Burn, look: Tuning['launchFlame']): void {
    const { uniforms } = this.mesh.material;
    uniforms.uFlame.value.set(look.colour).multiplyScalar(look.bright);
    uniforms.uHeart.value.set(look.heart).multiplyScalar(look.bright * 1.7);
    uniforms.uTime.value = time * look.flickerHz * Math.PI * 2;
    let count = 0;
    if (plume && plume.glow > 0.003) {
      this.root.setXYZ(count, plume.at.x, plume.at.y, plume.at.z);
      this.reach.setXYZ(count, plume.way.x, plume.way.y, plume.way.z);
      this.look.setXYZ(count, plume.wide, plume.glow * look.plume, PLUME);
      count += 1;
    }
    this.jets.forEach((jet, i) => {
      const strength = Math.max(thrust, jet.side ? jet.side * push * PUSHES : 0);
      if (strength <= 0.01 || count >= MOST) return;
      const { on, size } = jet;
      at.copy(jet.at).applyMatrix4(on.matrixWorld);
      way.copy(jet.way).transformDirection(on.matrixWorld);
      const wide = size * look.width * (0.75 + 0.25 * Math.min(1, strength));
      this.root.setXYZ(count, at.x, at.y, at.z);
      way.multiplyScalar(size * look.length * strength * breath(time, i, look));
      this.reach.setXYZ(count, way.x, way.y, way.z);
      this.look.setXYZ(count, wide, Math.min(1.2, 0.35 + strength * 0.75) * look.jets, i);
      count += 1;
    });
    this.mesh.geometry.instanceCount = count;
    this.mesh.visible = count > 0;
    for (const list of [this.root, this.reach, this.look]) list.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

const VERTEX = `
attribute vec3 root, reach, look;
varying vec3 vAt;
varying vec2 vLook;
varying float vEnd;
void main() {
  vec3 base = (viewMatrix * vec4(root, 1.)).xyz;
  vec3 run = (viewMatrix * vec4(reach, 0.)).xyz;
  // About its own length, it always shows its flat to the camera.
  vec3 side = cross(run, base + run * .4);
  float across = length(side);
  // Seen from its end a blade would vanish: it is a disc of light from there.
  float end = 1. - smoothstep(.05, .5, across / max(1e-4, length(run) * length(base + run * .4)));
  float far = 1.;
  if (look.z < 0.) {
    // The one long flame is always a line, as wide on the picture however far off, and it ends before the lens.
    end = 0.;
    if (run.z > 0.) run *= clamp((-2. - base.z) / run.z, 0., 1.);
    far = -(base + run * position.y).z;
  }
  side = across > 1e-4 ? side / across : vec3(1., 0., 0.);
  vec3 up = mix(run, normalize(cross(base, side)) * -look.x * 2.6, end);
  vec3 at = base + side * position.x * look.x * far * mix(1., 1.3, end) + up * (position.y - end * .5);
  vLook = look.yz;
  vEnd = end;
  gl_Position = projectionMatrix * vec4(at, 1.);
  // It goes evenly along the picture, not along the flame: most of a long one that leads away is far off.
  vAt = vec3(position.xy, 1.) * (look.z < 0. ? gl_Position.w : 1.);
}`;

const FRAGMENT = `
uniform vec3 uFlame, uHeart;
uniform float uTime;
varying vec3 vAt;
varying vec2 vLook;
varying float vEnd;
void main() {
  vec2 at = vAt.xy / vAt.z;
  float y = clamp(at.y, 0., 1.);
  // A flame is widest a little way out, and comes to a point. The one long flame is a drop, and runs out into a line.
  float wide = vLook.y < 0.
    ? 2.6 * sqrt(y) * (1. - y)
    : (.42 + .58 * smoothstep(0., .16, y)) * pow(1. - y, .55);
  float ripple = sin(y * 23. - uTime + vLook.y * 4.) * .05 * y;
  float x = abs(at.x + ripple) / max(wide, 1e-3);
  float body = pow(max(0., 1. - x), 1.6);
  float heart = pow(max(0., 1. - x * 1.9), 2.) * pow(1. - y, 1.8);
  // The bright knots in a jet that is faster than sound.
  float knots = 1. + .35 * sin(y * 46. - vLook.y) * (1. - y) * heart;
  float d = length(vec2(at.x, (y - .5) * 2.));
  float disc = pow(max(0., 1. - d), 2.2);
  vec3 light = uFlame * body * pow(1. - y, .8) + uHeart * heart * knots;
  // The one long flame is not cut off where it begins.
  if (vLook.y < 0.) light *= smoothstep(0., .07, y);
  light = mix(light, uFlame * disc + uHeart * disc * disc * 1.4, vEnd);
  gl_FragColor = vec4(light * vLook.x, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
