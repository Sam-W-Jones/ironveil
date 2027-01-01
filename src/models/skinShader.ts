import {
  Color,
  Vector2,
  Vector3,
  Vector4,
  type MeshStandardMaterial,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import { NOISE_GLSL } from './noise';
import { ROLES, type Role } from './roles';

/** A role's colour and finish. */
interface Finish {
  /** Its colour while its part is not selected, and while it is. */
  readonly idle: number;
  readonly selected: number;
  readonly metalness: number;
  readonly roughness: number;
  /** The light it gives off, for the two roles that do. */
  readonly light?: { readonly colour: Color; readonly idle: number; readonly selected: number };
}

const FINISHES: Record<Role, Finish> = {
  base: { idle: 0x47484c, selected: 0x4c4d52, metalness: 0.5, roughness: 0.52 },
  dark: { idle: 0x19191b, selected: 0x1c1c1f, metalness: 0.5, roughness: 0.5 },
  plate: { idle: 0x808185, selected: 0x929398, metalness: 0.45, roughness: 0.5 },
  light: { idle: 0x3b3c3f, selected: 0x8f9094, metalness: 0.45, roughness: 0.45 },
  accent: { idle: 0x38393c, selected: 0xff7010, metalness: 0.2, roughness: 0.45 },
  steel: { idle: 0x58595d, selected: 0x8b8c90, metalness: 0.85, roughness: 0.33 },
  glow: {
    idle: 0x0b0a0a,
    selected: 0xff6a10,
    metalness: 0,
    roughness: 0.6,
    light: { colour: new Color(1, 0.27, 0.02), idle: 0, selected: 2.1 },
  },
  eye: {
    idle: 0x000000,
    selected: 0x000000,
    metalness: 0,
    roughness: 1,
    light: { colour: new Color(1, 0.36, 0.02), idle: 2.1, selected: 2.1 },
  },
  decal: { idle: 0x9a9b9e, selected: 0xc9cacd, metalness: 0.1, roughness: 0.6 },
  ink: { idle: 0x0c0c0d, selected: 0x101011, metalness: 0.1, roughness: 0.6 },
};

/** One number list for all roles in order, as a GLSL array takes it. */
const perRole = (numbers: (finish: Finish) => readonly number[]): { value: Float32Array } => ({
  value: new Float32Array(ROLES.flatMap((role) => numbers(FINISHES[role]))),
});

const lightOf = (finish: Finish, state: 'idle' | 'selected'): number[] =>
  finish.light
    ? finish.light.colour.clone().multiplyScalar(finish.light[state]).toArray()
    : [0, 0, 0];

/** The finishes, and the seconds a veil's veins have crept, shared by every skin. */
const finishUniforms = {
  uIdle: perRole((f) => new Color(f.idle).toArray()),
  uPicked: perRole((f) => new Color(f.selected).toArray()),
  uIdleLight: perRole((f) => lightOf(f, 'idle')),
  uPickedLight: perRole((f) => lightOf(f, 'selected')),
  uFinish: perRole((f) => [f.metalness, f.roughness]),
  uCreep: { value: 0 },
  uVeilRim: { value: 0 },
  uMatte: { value: 0 },
};

/** Lets the veins of every veiled skin creep on. Call it once a frame. */
export function creep(dt: number): void {
  finishUniforms.uCreep.value += dt;
}

/**
 * How much edge light every veiled part has, from 0: none in the refit bay and
 * in the lit sectors. A stage that wants it sets it before it draws, and puts
 * it back after.
 */
export function veilRim(light: number): void {
  finishUniforms.uVeilRim.value = light;
}

/** The roughest a plate is made to be, for one that must not glint. */
const MATTE = 0.85;

/**
 * How dull every plate is made, from 0 for as polished as it is to 1, and the veins on a veiled one
 * with it. A plate that turns fast under a strong light flashes as it does, and thin bright lines
 * flicker as the camera sweeps over them. A stage that sets it puts it back after it has drawn.
 */
export function dull(share: number): void {
  finishUniforms.uMatte.value = share * MATTE;
}

/**
 * The edge light of veiled parts in a sector whose key light is `key`: all of
 * `rimLight` in the dark, none from `below` upward, so that a lit sector
 * looks as it did.
 */
export const veilRimOf = (rimLight: number, below: number, key: number): number =>
  rimLight * Math.max(0, 1 - key / below);

/** Above and below everything there is. */
export const EVERYWHERE = 1e5;

/** One skin's own state. `Skin` says what each does. */
export const createSkinUniforms = () => ({
  uSelected: { value: 0 },
  uGlow: { value: 0 },
  uHeat: { value: 1 },
  uCut: { value: 0 },
  uDir: { value: 0 },
  uScan: { value: 0 },
  uScanA: { value: 0 },
  uLift: { value: 0 },
  uFlash: { value: 0 },
  uFlashColour: { value: new Color(1, 1, 1) },
  uStruck: { value: 0 },
  uStruckFrom: { value: new Vector3(0, 1, 0) },
  uSeams: { value: 0 },
  uSeamColour: { value: new Color(1, 0.36, 0.05) },
  uOwn: { value: 0 },
  uOwnColour: { value: new Color(1, 1, 1) },
  uGloss: { value: 0 },
  uLights: { value: 1 },
  uLit: { value: new Vector2(-EVERYWHERE, EVERYWHERE) },
  uTint: { value: new Color(1, 1, 1) },
  uOffline: { value: 0 },
  uOpacity: { value: 1 },
  uVeil: { value: 0 },
  uLimp: { value: new Vector4(0, 0, 0, 1) },
});

export type SkinUniforms = ReturnType<typeof createSkinUniforms>;

const VERTEX_HEAD = `#include <common>
attribute float role;
attribute float shade;
uniform vec3 uIdle[${ROLES.length}], uPicked[${ROLES.length}];
uniform vec3 uIdleLight[${ROLES.length}], uPickedLight[${ROLES.length}];
uniform vec2 uFinish[${ROLES.length}];
uniform float uSelected, uGlow, uVeil;
uniform vec3 uTint;
uniform vec4 uLimp;
varying vec3 vOP;
varying vec3 vWP;
varying float vShade;
flat varying float vScale;
flat varying vec3 vTint;
flat varying vec3 vLight;
flat varying vec2 vFinish;
flat varying float vTrim;`;

// What sticks out furthest bends the most: aerials whip, and the plates at their feet stay where they are.
const VERTEX_LIMP = `#include <begin_vertex>
float limp = max(0., length(position) - uLimp.w);
transformed += uLimp.xyz * limp * limp;`;

/** How much of its colour a veiled part keeps. */
const VEIL_SHARE = 0.4;

// A decal's own matrix stretches x and y but never z, so z gives the model's size.
const VERTEX_BODY = `#include <project_vertex>
vOP = position;
vWP = (modelMatrix * vec4(transformed, 1.)).xyz;
vScale = length(modelMatrix[2].xyz);
int r = int(role + .5);
float picked = r == ${ROLES.indexOf('glow')} ? max(uSelected, uGlow) : uSelected;
vShade = shade;
// A veiled part is nearly black, but for its orange when it is selected.
float veil = r == ${ROLES.indexOf('accent')} ? uVeil * (1. - picked) : uVeil;
vTint = mix(uIdle[r] * uTint, uPicked[r], picked) * mix(1., ${VEIL_SHARE}, veil);
vLight = mix(uIdleLight[r], uPickedLight[r], picked);
vFinish = uFinish[r];
vTrim = r == ${ROLES.indexOf('accent')} ? 1. : 0.;`;

/**
 * `ditherAt` gives each pixel of an 8 by 8 block its own threshold, spread
 * evenly from 0 to 1, so leaving out the pixels above a share thins a piece
 * out evenly.
 */
const FRAGMENT_HEAD = `#include <common>
varying vec3 vOP;
varying vec3 vWP;
varying float vShade;
flat varying float vScale;
flat varying vec3 vTint;
flat varying vec3 vLight;
flat varying vec2 vFinish;
flat varying float vTrim;
uniform float uHeat, uCut, uDir, uScan, uScanA, uLift, uFlash, uOffline, uOpacity, uVeil, uCreep, uVeilRim, uMatte;
uniform float uStruck, uSeams, uOwn, uGloss, uLights;
uniform vec2 uLit;
uniform vec3 uFlashColour, uStruckFrom, uSeamColour, uOwnColour;
${NOISE_GLSL}
float dither2(vec2 p) { p = floor(p); return fract(p.x * .5 + p.y * p.y * .75); }
float dither4(vec2 p) { return dither2(p * .5) * .25 + dither2(p); }
float ditherAt(vec2 p) { return dither4(p * .5) * .25 + dither2(p) + 1. / 128.; }`;

const CUT = `#include <clipping_planes_fragment>
if (ditherAt(gl_FragCoord.xy) >= uOpacity) discard;
float cutD = 1e3;
if (uDir != 0.) {
  vec3 grain = vWP / vScale;
  cutD = ((uCut - vWP.y) / vScale + (ns(grain * 7.) - .5) * .35 + (ns(grain * 28.) - .5) * .12) * uDir;
  if (cutD < 0.) discard;
}`;

// Broad stains, vertical streaks and fine grain, worked out from the place on the model.
const COLOUR = `#include <color_fragment>
float g1 = ns(vOP * 3.1), g2 = ns(vOP * vec3(38., 9., 38.)), g3 = ns(vOP * 55.);
diffuseColor.rgb *= vTint * vShade * (.78 + .3 * g1 + .16 * g2);`;

const ROUGHNESS = `#include <roughnessmap_fragment>
roughnessFactor = clamp(vFinish.y + (g1 - .5) * .3 + (g3 - .5) * .16 - uVeil * .22 - uGloss * .3, max(.14, uMatte), 1.);`;

const METALNESS = `#include <metalnessmap_fragment>
metalnessFactor = mix(vFinish.x, .92, uGloss);`;

const LIGHT = `#include <emissivemap_fragment>
// A hair over 1, it would be a power of less than nothing below.
float facing = min(1., abs(dot(normal, normalize(vViewPosition))));
vec3 pale = vec3(.62, .74, .7);
// What is orange on other parts is pale on a veiled one.
float brightest = max(vLight.r, max(vLight.g, vLight.b));
vec3 glowing = mix(uOwn > 0. ? uOwnColour * brightest : vLight, pale * brightest, uVeil);
// Its lamps may be lit only between two heights, as they come on or go out in turn.
float alive = uLights * (1. - uOffline) * step(uLit.x, vWP.y) * step(vWP.y, uLit.y);
totalEmissiveRadiance += glowing * uHeat * alive;
// A machine with a light of its own wears it on its panels, and along its sharpest edges.
totalEmissiveRadiance += uOwnColour * uOwn * alive * (vTrim * .9 * vShade + .2 * smoothstep(1.35, 1.75, vShade));
if (uSeams > 0.) {
  // Light from inside: out of the recesses, and through cracks that run where the noise crosses
  // its middle. They open patch by patch as the share grows, and wider at the end.
  float open = smoothstep(0., .25, uSeams - ns(vOP * .55 + 7.) * .9);
  float c = ns(vOP * .8 + 3.) * .78 + ns(vOP * 2.9) * .22;
  float broad = .012 + .03 * uSeams;
  float seen = max(broad, fwidth(c) * 1.2);
  float crack = (1. - smoothstep(seen * .4, seen, abs(c - .5))) * broad / seen;
  float recess = 1. - smoothstep(.12, .5, vShade);
  totalEmissiveRadiance += uSeamColour * open * (crack * 2.4 + recess * .5);
}
if (uVeil > 0.) {
  // Veins run where two slow clouds of noise cross their middles, and creep as the clouds do.
  float a = ns(vOP * 1.5 + vec3(0., uCreep * .05, 0.));
  float b = ns(vOP * 4.1 - vec3(uCreep * .07, 0., 0.));
  // One finer than a pixel is drawn a pixel wide and as much dimmer, so that a small mech does not sparkle.
  vec2 fine = vec2(.028, .024), wide = max(fine, fwidth(vec2(a, b)) * 1.5);
  vec2 line = (1. - smoothstep(vec2(0.), wide, abs(vec2(a, b) - .5))) * fine / wide;
  float veins = line.x * smoothstep(.4, .62, b) + line.y * smoothstep(.55, .66, a) * .4;
  totalEmissiveRadiance += pale * .6 * veins * uVeil * vShade * (1. - uOffline) * (1. - uMatte * .7);
  // Nearly black, it is lost on a dark floor: a thin edge of light, where the surface turns away, stands it off.
  totalEmissiveRadiance += pale * uVeilRim * uVeil * pow(1. - facing, 3.) * alive;
}
totalEmissiveRadiance += vec3(1., .36, .05) * (
  4. * exp(-max(cutD, 0.) * 14.)
  + uScanA * 2.2 * exp(-abs(vWP.y - uScan) / vScale * 9.)
  + uLift * .55 * pow(1. - facing, 3.));`;

/** How much of the light falling on an offline part it still returns. */
const OFFLINE_SHARE = 0.14;

const FINISH = `
outgoingLight = (totalDiffuse + totalSpecular) * mix(1., ${OFFLINE_SHARE}, uOffline) + totalEmissiveRadiance;
if (uStruck > 0.) {
  // A blow lights the plates that face it by their own colour, and every edge, so that the shape still shows.
  float toward = max(0., dot(normal, normalize((viewMatrix * vec4(uStruckFrom, 0.)).xyz)));
  outgoingLight += uFlashColour * uStruck
    * (toward * toward * (diffuseColor.rgb * 2.2 + .03 * vShade) + .35 * pow(1. - facing, 3.) + .2 * smoothstep(1.2, 1.7, vShade));
}
outgoingLight = mix(outgoingLight, uFlashColour, uFlash);
#include <opaque_fragment>`;

/**
 * Teaches a standard material the roles and everything a skin can show. The
 * cache key is the same for every skin, so they all share one compiled
 * program and only their numbers differ.
 */
export function wearSkin(material: MeshStandardMaterial, uniforms: SkinUniforms): void {
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    Object.assign(shader.uniforms, finishUniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', VERTEX_HEAD)
      .replace('#include <begin_vertex>', VERTEX_LIMP)
      .replace('#include <project_vertex>', VERTEX_BODY);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', FRAGMENT_HEAD)
      .replace('#include <clipping_planes_fragment>', CUT)
      .replace('#include <color_fragment>', COLOUR)
      .replace('#include <roughnessmap_fragment>', ROUGHNESS)
      .replace('#include <metalnessmap_fragment>', METALNESS)
      .replace('#include <emissivemap_fragment>', LIGHT)
      .replace('#include <opaque_fragment>', FINISH);
  };
  material.customProgramCacheKey = () => 'mech';
}
