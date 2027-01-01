import { Color, MeshStandardMaterial, type WebGLProgramParametersWithUniforms } from 'three';
import type { Tuning } from '../config/tuning';
import type { PlaceId } from '../data/modelIds';
import { ROLES, type Role } from '../models/roles';
import { createSkinUniforms, wearSkin } from '../models/skinShader';

/** What a surface is made of, which decides how it is worn: see `WEAR`. */
const KINDS = ['metal', 'paint', 'stone', 'cloth', 'sheet'] as const;
type Kind = (typeof KINDS)[number];

/** One role's colour and finish. */
interface Finish {
  readonly colour: string;
  readonly metalness: number;
  readonly roughness: number;
  readonly kind: Kind;
}

/**
 * What cover and crates are made of. They are drawn in the kit's roles, but
 * a role is not what it is on a mech: `light`, `accent` and `plate` are the
 * place's three paints, `ink` its straps and hoses, `decal` its stencils, and
 * none of them lights up.
 */
export type CoverRole = Exclude<Role, 'glow' | 'eye'>;
type Finishes = Readonly<Record<CoverRole, Finish>>;

const metal = (colour: string, roughness = 0.55, metalness = 0.5): Finish => ({
  colour,
  metalness,
  roughness,
  kind: 'metal',
});
const paint = (colour: string, roughness = 0.62): Finish => ({
  colour,
  metalness: 0.15,
  roughness,
  kind: 'paint',
});
const stone = (colour: string): Finish => ({
  colour,
  metalness: 0,
  roughness: 0.82,
  kind: 'stone',
});

/** What every place has: recesses, bare steel, webbing and stencils. */
const common = ({ cover }: Tuning) => ({
  dark: metal(cover.darkColor),
  steel: metal(cover.steelColor, 0.36, 0.85),
  ink: {
    colour: cover.strapColor,
    metalness: 0,
    roughness: 0.9,
    kind: 'cloth',
  } satisfies Finish as Finish,
  decal: paint(cover.stencilColor, 0.75),
});

const COVER_FINISHES: Readonly<Record<PlaceId, (tuning: Tuning) => Finishes>> = {
  yards: (tuning) => ({
    ...common(tuning),
    base: metal(tuning.cover.yardsMetal),
    light: paint(tuning.cover.yardsSlate),
    accent: paint(tuning.cover.yardsOxide),
    plate: paint(tuning.cover.yardsSand),
  }),
  halls: (tuning) => ({
    ...common(tuning),
    base: metal(tuning.cover.hallsMetal, 0.5),
    light: paint(tuning.cover.hallsGreen, 0.5),
    accent: paint(tuning.cover.hallsBrown, 0.5),
    plate: paint(tuning.cover.hallsGrey, 0.5),
  }),
  deep: (tuning) => ({
    ...common(tuning),
    base: stone(tuning.cover.deepStone),
    plate: stone(tuning.cover.deepCut),
    light: paint(tuning.cover.deepShell, 0.55),
    accent: metal(tuning.cover.deepGlass, 0.5, 0),
  }),
};

/** A crate's are the same in every place, so that you learn once what gives way. */
const crateFinishes = (tuning: Tuning): Finishes => {
  const { boardColor, frameColor, strapColor } = tuning.crateLook;
  const board: Finish = { colour: boardColor, metalness: 0.1, roughness: 0.78, kind: 'sheet' };
  return {
    ...common(tuning),
    base: metal(frameColor, 0.6),
    light: board,
    accent: board,
    plate: board,
    ink: { colour: strapColor, metalness: 0, roughness: 0.9, kind: 'cloth' },
  };
};

const listOf = (finishes: Finishes, numbers: (finish: Finish) => readonly number[]) =>
  new Float32Array(
    ROLES.flatMap((role) => numbers(finishes[role === 'glow' || role === 'eye' ? 'dark' : role])),
  );

const VERTEX_HEAD = `#include <common>
attribute vec3 grain;
uniform float uKind[${ROLES.length}];
uniform float uLid, uSide;
flat varying float vKind;
varying float vPlain;
varying float vDim;`;

/** How deep the colours are: the lights are strong, and a mech's own metal is dark. */
const DEPTH = 0.36;

/**
 * The tops lie flat under the key light and the studio's reflection, which
 * would wash out any colour, so they return less of both than the fronts.
 * `vPlain` keeps the shade as it was baked, for telling an edge from a face.
 * A loose piece's pattern goes with it, by where it was when whole.
 */
const VERTEX_BODY = `#include <project_vertex>
vKind = uKind[int(role + .5)];
vPlain = shade;
vDim = mix(uSide, uLid, smoothstep(.3, .8, normal.y));`;

const FRAGMENT_HEAD = `#include <common>
flat varying float vKind;
varying float vPlain;
varying float vDim;
uniform float uWear, uGlint;
uniform vec3 uBare;`;

/**
 * How a surface is worn, worked out from the place on it. Paint has come off
 * along the edges and in flakes, down to dull steel; stone is mottled,
 * grained and cracked; cloth and thin sheet have a grain of their own.
 */
const WEAR = `#include <normal_fragment_maps>
float edge = smoothstep(1.25, 1.75, vPlain);
float stain = ns(vOP * vec3(.8, .8, 1.1) + 9.);
float bump = 0.;
if (vKind < .5) {
  diffuseColor.rgb *= .7 + .5 * stain;
} else if (vKind < 1.5) {
  float flake = ns(vOP * 4.3) * .6 + ns(vOP * 17.) * .4;
  float bare = smoothstep(0., .09, flake - 1.06 + uWear * .5 + edge * .4);
  diffuseColor.rgb *= .62 + .62 * stain;
  diffuseColor.rgb = mix(diffuseColor.rgb, uBare * min(vShade, ${1.4 * DEPTH}) * (.6 + .5 * g3), bare);
  metalnessFactor = mix(metalnessFactor, .6, bare);
  roughnessFactor = mix(roughnessFactor, .5, bare);
  bump = g1 * .03 - bare * .012;
} else if (vKind < 2.5) {
  float broad = ns(vOP * 1.4 + 3.), mid = ns(vOP * 6.1), fine = ns(vOP * 31.);
  diffuseColor.rgb *= .5 + .6 * broad + .36 * mid + .3 * (fine - .5);
  // Hairline cracks run where a slow cloud of noise crosses its middle.
  float c = ns(vOP * .95 + 5.) * .74 + mid * .26;
  float wide = max(.008, fwidth(c) * 1.1);
  float crack = (1. - smoothstep(wide * .3, wide, abs(c - .5))) * .008 / wide * smoothstep(.35, .6, broad);
  diffuseColor.rgb *= 1. - .8 * crack;
  bump = broad * .11 + mid * .035 + fine * .009 - crack * .04;
} else if (vKind < 3.5) {
  diffuseColor.rgb *= .7 + .5 * g3;
} else {
  float speck = ns(vOP * 41.), scuff = smoothstep(.6, .8, ns(vOP * vec3(7., 7., 12.) + 2.));
  diffuseColor.rgb *= (.66 + .16 * speck + .4 * stain) * (1. - .25 * scuff);
}
// Dirt gathers where little light gets in.
diffuseColor.rgb *= .6 + .4 * smoothstep(.2, .8, vPlain);
if (bump != 0.) {
  vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition);
  vec3 r1 = cross(py, normal), r2 = cross(normal, px);
  float det = dot(px, r1);
  vec3 slope = sign(det) * (dFdx(bump) * r1 + dFdy(bump) * r2) * vScale;
  vec3 tipped = abs(det) * normal - slope;
  float size = dot(tipped, tipped);
  // A side seen edge on has no slope to work out. With none, one pixel of it could light the whole picture.
  if (size > 1e-12) normal = tipped / sqrt(size);
}`;

/**
 * The tone mapping takes as much from each channel of a dark colour, so that
 * a dull brown in shadow comes out orange. This keeps it as dark, but in its
 * own hue: see also floor.ts.
 */
const HUE = `{
  outgoingLight = max(outgoingLight * vDim, 0.);
  // Bare edges catch the lamp, and must not shine like a shot.
  float most = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b)) / uGlint;
  outgoingLight /= pow(1. + pow(most, 4.), .25);
  float least = max(1e-4, min(outgoingLight.r, min(outgoingLight.g, outgoingLight.b)));
  outgoingLight *= least < .08 ? 6.25 * least : 1. - .04 / least;
  least = min(outgoingLight.r, min(outgoingLight.g, outgoingLight.b));
  outgoingLight += (least < .04 ? .4 * sqrt(max(least, 0.)) : least + .04) - least;
}
#include <opaque_fragment>`;

/** Cover is what a crate's light is measured against. */
const COVER_LIGHT = { light: 1, sideLight: 1 };

/** One material for all the cover of a place, or with `crates` for all its crates. It never lights up, takes no hit and has no lettering. */
export class CoverSkin {
  readonly material: MeshStandardMaterial;

  constructor(tuning: Tuning, place: PlaceId, crates = false) {
    const finishes = crates ? crateFinishes(tuning) : COVER_FINISHES[place](tuning);
    const { lidLight, sideLight, hallsLight, deepLight, glint, wear, bareColor } = tuning.cover;
    const share = { yards: 1, halls: hallsLight, deep: deepLight }[place];
    const { light: top, sideLight: front } = crates ? tuning.crateLook : COVER_LIGHT;
    const own = {
      uIdle: { value: listOf(finishes, ({ colour }) => new Color(colour).toArray()) },
      uPicked: { value: listOf(finishes, ({ colour }) => new Color(colour).toArray()) },
      uFinish: { value: listOf(finishes, (f) => [f.metalness, f.roughness]) },
      uKind: { value: listOf(finishes, ({ kind }) => [KINDS.indexOf(kind)]) },
      uLid: { value: lidLight * share * top },
      uSide: { value: sideLight * share * front },
      uWear: { value: wear },
      uGlint: { value: glint },
      uBare: { value: new Color(bareColor) },
    };
    this.material = new MeshStandardMaterial();
    wearSkin(this.material, createSkinUniforms());
    const asMech = this.material.onBeforeCompile;
    this.material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms, renderer) => {
      asMech.call(this.material, shader, renderer);
      Object.assign(shader.uniforms, own);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', VERTEX_HEAD)
        .replace('#include <project_vertex>', VERTEX_BODY)
        .replace('vOP = position;', 'vOP = grain;')
        .replace('vShade = shade;', `vShade = shade * ${DEPTH};`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', FRAGMENT_HEAD)
        .replace('#include <normal_fragment_maps>', WEAR)
        .replace('#include <opaque_fragment>', HUE);
    };
    this.material.customProgramCacheKey = () => 'cover';
  }

  dispose(): void {
    this.material.dispose();
  }
}
