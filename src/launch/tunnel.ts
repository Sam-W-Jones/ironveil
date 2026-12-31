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

const LONG = 760;

/**
 * The barrel as it goes by at speed. Its rings pass thirty times a second,
 * which must not flicker, for some eyes cannot bear that: this is a plain tube
 * on which they are already smeared into long steady bars, a little brighter
 * and darker along their length. One ring in many is a gate, brighter than the
 * rest, and those go by on the beat, never more than three in a second.
 */
export class Tunnel {
  readonly root = new Group();
  private readonly material: ShaderMaterial;

  constructor() {
    this.material = new ShaderMaterial({
      uniforms: {
        uShift: { value: 0 },
        uGate: { value: 0 },
        uLanes: { value: 150 },
        uGap: { value: 100 },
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

  /** `beats` is how long the ride has gone on, in beats of `beat` milliseconds, and `fire` how hard the mech burns. `still` stops it. */
  pose(
    beats: number,
    beat: number,
    fire: number,
    still: boolean,
    { launchLight: light, launchWorld: world }: Tuning,
  ): void {
    const { uniforms } = this.material;
    const gap = (world.rideSpeed * beat) / 1000;
    uniforms.uShift.value = still ? 0 : gap * beats;
    // The first gate is a beat in: the cut to the ride is as bright as one.
    uniforms.uGate.value = still || beats < 0.6 ? 0 : 0.25 + 0.75 * light.flash;
    uniforms.uGap.value = gap;
    // A frame is open for half of a sixtieth of a second.
    uniforms.uBlur.value = 1.4 + world.rideSpeed / 120;
    uniforms.uRing.value.set(light.ringColour);
    uniforms.uBar.value = light.ringBar;
    uniforms.uStreaks.value = world.streaks;
    uniforms.uLanes.value = world.lanes;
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
uniform float uShift, uGate, uGap, uBlur, uBar, uStreaks, uFire, uLanes;
varying vec3 vAt;
varying float vFlat;
float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
// A line of light w wide every gap, smeared by b: how much of the smear it fills.
float bar(float z, float w, float b) {
  float at = abs(mod(z + uGap * .5, uGap) - uGap * .5);
  float reach = (w + b) * .5;
  return clamp((reach - at) / max(b, .01), 0., 1.) * min(1., w / b);
}
// Lines that are long along the barrel and thin across it, each in its own lane.
float dashes(float lane, float z, float run, float share) {
  float cell = floor(z / run);
  float at = fract(z / run);
  float here = step(1. - share, hash(vec2(lane, cell)));
  return here * smoothstep(0., .3, at) * smoothstep(1., .5, at) * (.5 + .5 * hash(vec2(cell, lane)));
}
void main() {
  float z = vAt.z + uShift;
  float open = uBlur + fwidth(vAt.z) * 1.5;
  float around = atan(vAt.x, vAt.y - ${BARREL.axis.toFixed(2)}) / 6.2831853 + .5;
  float across = vFlat > .5 ? vAt.x / 16. : around;
  float lanes = vFlat > .5 ? 26. : uLanes;
  float block = fract(around * 10.);
  float edge = smoothstep(.1, .17, block) * smoothstep(.9, .83, block);
  if (vFlat > .5) edge = .0;
  float gate = bar(z, 3., open) * edge * uGate;
  float spill = bar(z, 14., open + 12.) * uGate;
  float lane = floor(across * lanes);
  float within = fract(across * lanes);
  float thin = smoothstep(0., .35, within) * smoothstep(1., .65, within);
  // A few lanes are lit all along. Lines rush by on the rest: many, but too dim to be a flash.
  float lines = smoothstep(.8, 1., hash(vec2(lane, 7.))) * .6;
  float run = 80. + 70. * hash(vec2(lane, 3.));
  lines += .42 * max(dashes(lane, z, run, .32), dashes(lane + 500., z * .8, 170., .2));
  lines *= thin;
  float seams = .55 + .45 * smoothstep(.0, .06, abs(block - .5) * 2.) * (vFlat > .5 ? 1. : smoothstep(1., .9, abs(block - .5) * 2.));
  float plate = .6 + .4 * hash(vec2(floor(around * 30.), 5.));
  vec3 colour = uRing * (.1 + .17 * edge + .23 * spill) * seams * plate;
  colour += uRing * gate * uBar * .55;
  colour += uRing * lines * uStreaks * (1. + .67 * spill);
  if (vFlat > .5) {
    float rail = smoothstep(.75, .35, abs(abs(vAt.x) - ${RAIL.x.toFixed(2)}));
    colour = colour * .55 + uRing * rail * (1.17 + 1. * spill);
  }
  // Its own fire on the walls behind it, and the dark it came out of.
  float behind = max(0., -vAt.z);
  float warm = uFire * smoothstep(5., -6., vAt.z) * exp(-behind * .03);
  colour += vec3(1., .36, .1) * warm * (.12 + .5 * lines + .1 * spill) * seams * plate;
  colour = mix(colour, uRing * 1.67, smoothstep(120., 360., behind) * .6);
  gl_FragColor = vec4(colour, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
