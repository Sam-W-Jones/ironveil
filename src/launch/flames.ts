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
import { SIDES } from '../models/motion';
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
  /** For a jet of the wings: its side, and how far out it opens, from 0 to 1. */
  readonly wing?: { readonly side: 1 | -1; readonly out: number };
}

/** How many feathers of flame each wing has. */
const FEATHERS = 5;

/** The jets of a mech: its back part's own nozzles, its calves, its soles, and the wings that open for the pose. */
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
    });
    for (let i = 0; i < FEATHERS; i++) {
      const out = i / (FEATHERS - 1);
      jets.push({
        on: back,
        at: new Vector3(side * (0.5 + out * 0.25), 0.1 + out * 0.45, -0.3),
        way: new Vector3(0, -0.4, -0.9),
        size: 0.34 + 0.12 * Math.sin(out * Math.PI),
        wing: { side, out },
      });
    }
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
      });
      jets.push({ on: foot, at: new Vector3(0, -0.5, 0), way: new Vector3(0, -1, 0), size: 0.4 });
    }
  } else {
    for (const side of [1, -1]) {
      jets.push({
        on: nodes.pelvis,
        at: new Vector3(side * 0.7, -1.1, -0.5),
        way: new Vector3(0, -0.95, -0.3).normalize(),
        size: 0.46,
      });
    }
  }
  return jets;
}

const MOST = 40;

/** How a jet burns at a moment. */
export interface Burn {
  /** How hard all of them burn: 1 is full thrust. */
  readonly thrust: number;
  /** How far the wings are open, from 0 to 1. */
  readonly wings: number;
  /** The picture's own time in seconds, for the flicker. */
  readonly time: number;
}

const at = new Vector3();
const way = new Vector3();
const splayed = new Vector3();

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
  burn({ thrust, wings, time }: Burn, look: Tuning['launchFlame']): void {
    const { uniforms } = this.mesh.material;
    uniforms.uFlame.value.set(look.colour).multiplyScalar(look.bright);
    uniforms.uHeart.value.set(look.heart).multiplyScalar(look.bright * 1.7);
    uniforms.uTime.value = time;
    let count = 0;
    this.jets.forEach((jet, i) => {
      const strength = jet.wing ? wings : thrust;
      if (strength <= 0.01 || count >= MOST) return;
      const { on, size, wing } = jet;
      at.copy(jet.at).applyMatrix4(on.matrixWorld);
      if (wing) spread(wing, wings, look, way);
      else way.copy(jet.way);
      way.transformDirection(on.matrixWorld);
      const flicker = 1 + 0.1 * Math.sin(time * 71 + i * 2.7) + 0.06 * Math.sin(time * 113 + i);
      const long = wing
        ? look.wing * (0.45 + 0.55 * Math.sin((0.08 + wing.out * 0.62) * Math.PI)) * strength
        : size * look.length * strength;
      const wide = size * look.width * (wing ? 1.1 : 0.75 + 0.25 * Math.min(1, strength));
      this.root.setXYZ(count, at.x, at.y, at.z);
      way.multiplyScalar(long * flicker);
      this.reach.setXYZ(count, way.x, way.y, way.z);
      const glow = Math.min(1.2, 0.35 + strength * 0.75) * (wing ? look.wingBright : 1);
      this.look.setXYZ(count, wide, glow, i);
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

/** The way a feather of a wing points: all straight back and down while shut, and fanned out to the side when open. */
function spread(
  wing: NonNullable<Jet['wing']>,
  open: number,
  look: Tuning['launchFlame'],
  out: Vector3,
): void {
  const angle = ((look.wingFrom + (look.wingTo - look.wingFrom) * wing.out) * open * Math.PI) / 180;
  splayed.set(wing.side * Math.sin(angle), -Math.cos(angle), 0).multiplyScalar(0.92);
  out.set(splayed.x, splayed.y, -0.39 - 0.4 * (1 - open)).normalize();
}

const VERTEX = `
attribute vec3 root, reach, look;
varying vec2 vAt;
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
  side = across > 1e-4 ? side / across : vec3(1., 0., 0.);
  vec3 up = mix(run, normalize(cross(base, side)) * -look.x * 2.6, end);
  vec3 at = base + side * position.x * look.x * mix(1., 1.3, end) + up * (position.y - end * .5);
  vAt = vec2(position.x, position.y);
  vLook = look.yz;
  vEnd = end;
  gl_Position = projectionMatrix * vec4(at, 1.);
}`;

const FRAGMENT = `
uniform vec3 uFlame, uHeart;
uniform float uTime;
varying vec2 vAt;
varying vec2 vLook;
varying float vEnd;
void main() {
  float y = vAt.y;
  // A flame is widest a little way out, and comes to a point.
  float wide = (.42 + .58 * smoothstep(0., .16, y)) * pow(1. - y, .55);
  float ripple = sin(y * 23. - uTime * 60. + vLook.y * 4.) * .05 * y;
  float x = abs(vAt.x + ripple) / max(wide, 1e-3);
  float body = pow(max(0., 1. - x), 1.6);
  float heart = pow(max(0., 1. - x * 1.9), 2.) * pow(1. - y, 1.8);
  // The bright knots in a jet that is faster than sound.
  float knots = 1. + .35 * sin(y * 46. - vLook.y) * (1. - y) * heart;
  float d = length(vec2(vAt.x, (y - .5) * 2.));
  float disc = pow(max(0., 1. - d), 2.2);
  vec3 light = uFlame * body * pow(1. - y, .8) + uHeart * heart * knots;
  light = mix(light, uFlame * disc + uHeart * disc * disc * 1.4, vEnd);
  gl_FragColor = vec4(light * vLook.x, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
