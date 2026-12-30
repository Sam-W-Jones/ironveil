import {
  BackSide,
  Color,
  CylinderGeometry,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  Group,
} from 'three';
import type { Tuning } from '../config/tuning';
import { BARREL, RAIL } from './railKits';

/** How far apart the rings seem to be at speed: farther than they are, so that no frame shows them standing still. */
const SPACING = 26;
const LONG = 760;

/**
 * The barrel as it goes by at speed. The real one would flicker, since a ring
 * would jump more than the gap to the next from one frame to the next: this
 * is a plain tube whose rings are drawn already smeared by how far they move
 * while a frame is open.
 */
export class Tunnel {
  readonly root = new Group();
  private readonly material: ShaderMaterial;

  constructor() {
    this.material = new ShaderMaterial({
      uniforms: {
        uShift: { value: 0 },
        uBlur: { value: 4 },
        uRing: { value: new Color() },
        uBar: { value: 1 },
        uStreaks: { value: 1 },
        uFire: { value: 0 },
      },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      side: BackSide,
    });
    const wall = new CylinderGeometry(BARREL.radius - 1.3, BARREL.radius - 1.3, LONG, 60, 1, true);
    const tube = new Mesh(wall.rotateX(Math.PI / 2), this.material);
    tube.position.set(0, BARREL.axis, 0);
    const floor = new Mesh(new PlaneGeometry(16, LONG).rotateX(Math.PI / 2), this.material);
    floor.position.y = RAIL.top - 0.6;
    for (const mesh of [tube, floor]) {
      mesh.frustumCulled = false;
      this.root.add(mesh);
    }
  }

  /** `gone` is how far the mech has come since the ride began, `speed` how fast it goes, and `fire` how hard it burns. */
  pose(
    gone: number,
    speed: number,
    fire: number,
    { launchLight: light, launchWorld: world }: Tuning,
  ): void {
    const { uniforms } = this.material;
    uniforms.uShift.value = gone % (SPACING * 40);
    // A frame is open for half of a sixtieth of a second.
    uniforms.uBlur.value = 1.4 + speed / 120;
    uniforms.uRing.value.set(light.ringColour);
    uniforms.uBar.value = light.ringBar;
    uniforms.uStreaks.value = world.streaks;
    uniforms.uFire.value = fire;
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const child of this.root.children) (child as Mesh).geometry.dispose();
    this.material.dispose();
  }
}

const VERTEX = `
varying vec3 vAt;
varying float vFlat;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.);
  vAt = world.xyz;
  vFlat = abs(normal.y) > .999 && abs(position.y) < .01 ? 1. : 0.;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

const FRAGMENT = `
uniform vec3 uRing;
uniform float uShift, uBlur, uBar, uStreaks, uFire;
varying vec3 vAt;
varying float vFlat;
const float GAP = ${SPACING.toFixed(1)};
float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
// A line of light w wide every gap, smeared by b: how much of the smear it fills.
float bar(float z, float w, float b) {
  float at = abs(mod(z + GAP * .5, GAP) - GAP * .5);
  float reach = (w + b) * .5;
  return clamp((reach - at) / max(b, .01), 0., 1.) * min(1., w / b);
}
// A line that is long along the barrel and thin across it, in its own lane.
float dashes(float lane, float z, float run, float share) {
  float cell = floor(z / run);
  float seed = hash(vec2(lane, cell));
  float at = fract(z / run);
  return step(1. - share, seed) * smoothstep(0., .25, at) * smoothstep(1., .55, at) * (.4 + .6 * hash(vec2(cell, lane)));
}
void main() {
  float z = vAt.z + uShift;
  float open = uBlur + fwidth(vAt.z) * 1.5;
  float around = atan(vAt.x, vAt.y - ${BARREL.axis.toFixed(2)}) / 6.2831853 + .5;
  float across = vFlat > .5 ? vAt.x / 16. : around;
  float lanes = vFlat > .5 ? 26. : 150.;
  float block = fract(around * 10.);
  float edge = smoothstep(.1, .17, block) * smoothstep(.9, .83, block);
  if (vFlat > .5) edge = .0;
  float ring = bar(z, 1.5, open) * edge;
  float spill = bar(z, 12., open + 9.);
  float lane = floor(across * lanes);
  float within = fract(across * lanes);
  float thin = smoothstep(0., .3, within) * smoothstep(1., .7, within);
  float lines = dashes(lane, z, 90. + 70. * hash(vec2(lane, 3.)), .3) * thin;
  lines += dashes(lane + 500., z * .8, 170., .16) * thin * 1.4;
  float seams = .55 + .45 * smoothstep(.0, .06, abs(block - .5) * 2.) * (vFlat > .5 ? 1. : smoothstep(1., .9, abs(block - .5) * 2.));
  float plate = .35 + .65 * hash(vec2(floor(around * 30.), floor(z / 52.)));
  vec3 colour = uRing * (.016 + .085 * spill) * seams * plate;
  colour += uRing * ring * uBar * .8;
  colour += uRing * lines * uStreaks * (.16 + .3 * spill);
  if (vFlat > .5) {
    float rail = smoothstep(.75, .35, abs(abs(vAt.x) - ${RAIL.x.toFixed(2)}));
    colour = colour * .55 + uRing * rail * (.35 + .5 * spill);
  }
  // Its own fire on the walls behind it, and the dark it came out of.
  float behind = max(0., -vAt.z);
  float warm = uFire * smoothstep(5., -6., vAt.z) * exp(-behind * .03);
  colour += vec3(1., .36, .1) * warm * (.12 + .5 * lines + .2 * spill) * seams * plate;
  colour = mix(colour, uRing * .5, smoothstep(120., 360., behind) * .6);
  gl_FragColor = vec4(colour, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
