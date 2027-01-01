import { NOISE } from '../noise';
import { BIG, RAILS, STREETS, STREETS_GLSL, YARD } from './streets';

/** The haze between here and there, by the way one looks, and the light that the last burn throws down. */
const AIR = `
uniform vec3 uHazeColour, uHazeLit, uBurnAt, uBurnColour;
uniform float uHaze;
vec3 hazeAt(vec3 way) {
  float turn = atan(way.x, way.z);
  // There is light under it over the town and the works: patches of it, low along the horizon.
  float lit = smoothstep(-.2, 1.3, sin(turn * 2. + 2.2) * .8 + sin(turn * 5.3 + 1.) * .35 + .2);
  float low = exp(-abs(way.y) * 8.);
  return uHazeColour * (.34 + .9 * low) + uHazeLit * lit * low * low * .55;
}
vec3 hazed(vec3 light, vec3 to) {
  float far = length(to);
  float share = 1. - exp(-pow(far * uHaze, 1.25));
  return mix(light, hazeAt(to / far), share);
}
vec3 burnOn(vec3 at, vec3 normal) {
  vec3 to = uBurnAt - at;
  float far = dot(to, to) + 30.;
  return uBurnColour * max(0., dot(normal, normalize(to))) / far;
}`;

export const PLACED = `
varying vec3 vAt, vTo;
`;

export const GROUND_VERTEX = `
${PLACED}
void main() {
  vAt = position;
  vec4 world = modelMatrix * vec4(position, 1.);
  vTo = world.xyz - cameraPosition;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

export const GROUND_FRAGMENT = `
${PLACED}
uniform float uGround;
${NOISE}
${AIR}
${STREETS_GLSL}
const float APART = ${STREETS.apart.toFixed(1)}, WIDE = ${STREETS.wide.toFixed(1)}, BIG = ${BIG.toFixed(1)}, RAILS = ${RAILS.half.toFixed(1)};
const vec2 YARD = vec2(${YARD.x.toFixed(1)}, ${YARD.z.toFixed(1)});
float grain(vec2 p, float px, float f) {
  float seen = 1. - smoothstep(.25, .8, px * f);
  return seen <= 0. ? 0. : (noise(vec3(p * f, f)) - .5) * seen;
}
// A line of half width w at distance d, as faint as it is finer than a pixel.
float line(float d, float w, float px) {
  float wide = max(w, px * .7);
  return (1. - smoothstep(wide * .5, wide * 1.3, d)) * w / wide;
}
void main() {
  vec2 p = vAt.xz;
  float px = max(length(dFdx(p)), length(dFdy(p)));
  // Along the streets.
  vec2 g = alongAt(p);
  float broad = grain(p, px, .0013) + grain(p, px, .0041) * .7;
  float fine = grain(p, px, .021) * .7 + grain(p, px, .11) * .6 + grain(p, px, .57) * .5 + grain(p, px, 2.9) * .4;
  float town = smoothstep(.04, .3, townAt(p) + broad * .12);
  // Fields, each with a face of its own, and the town's bare ground.
  vec2 field = floor(vec2(g.x / 310. + broad * .6, g.y / 190.));
  float own = hash(vec3(field, 3.));
  vec3 earth = mix(vec3(.017, .0175, .017), vec3(.03, .027, .022), own) * (1. + broad * 1.1);
  vec3 lots = vec3(.034, .033, .032) * (1. + broad * .5);
  vec3 face = mix(earth, lots, town) * (1. + fine * 1.05);
  vec2 street = abs(fract(g / APART + .5) - .5) * APART;
  float road = max(1. - smoothstep(WIDE * .5 - .4 - px, WIDE * .5 + .4 + px, street.x), 1. - smoothstep(WIDE * .5 - .4 - px, WIDE * .5 + .4 + px, street.y)) * town;
  float kerb = min(abs(street.x - WIDE * .5), abs(street.y - WIDE * .5));
  vec2 in_ = abs(g) - YARD;
  float edge = max(in_.x, in_.y);
  road *= smoothstep(-px, px, edge);
  // The rails lie in a dark cut of their own, and the water takes all but the wide streets.
  float off = railsAt(p);
  float cut = 1. - smoothstep(RAILS - px, RAILS + px, abs(off));
  vec2 number = mod(floor(g / APART + .5), BIG);
  float bridge = max((1. - smoothstep(WIDE * .5 - px, WIDE * .5 + px, street.x)) * step(number.x, .5), (1. - smoothstep(WIDE * .5 - px, WIDE * .5 + px, street.y)) * step(number.y, .5)) * town;
  float shore = waterAt(p), wet = (1. - smoothstep(1. - px * .02, 1. + px * .02, shore)) * (1. - bridge);
  face = mix(face, vec3(.021, .022, .024) * (1. + fine * .7), road);
  face *= 1. + .5 * line(kerb, .35, px) * town * step(0., edge);
  face = mix(face, vec3(.015, .0145, .014) * (1. + fine * 1.2), cut * (1. - road));
  face += vec3(.05, .052, .056) * line(abs(abs(abs(off) - 5.) - 1.2), .22, px) * cut;
  // Still black water, with the sky in it, and a pale edge of stone.
  float ripple = grain(p, px, .016) + grain(p, px, .07) * .7;
  face = mix(face, vec3(.0065, .0085, .012) * (1. + ripple * 1.6), wet);
  face += vec3(.02, .02, .019) * line(abs(shore - 1.03) * 52., 1.1, px) * (1. - bridge) * town;
  // The yard: large plates of it, with the joints between, and one broad worn stripe round.
  float yard = 1. - smoothstep(-px, px, edge);
  vec2 plate = abs(fract(g / 9.7) - .5) * 9.7;
  float joint = max(line(4.85 - plate.x, .11, px), line(4.85 - plate.y, .11, px));
  float stains = smoothstep(.1, .5, grain(p, px, .06) + grain(p, px, .19) * .6 + .1);
  vec3 slab = vec3(.036, .036, .037) * (1. + (hash(vec3(floor(g / 9.7), 8.)) - .5) * .35 + fine * 1.1 - stains * .4);
  slab *= 1. - .7 * joint;
  float worn = smoothstep(-.12, .2, grain(p, px, .23) + grain(p, px, 1.1) * .7 + .06);
  slab += vec3(.05, .045, .034) * line(abs(edge + 5.5), .5, px) * worn;
  face = mix(face, slab, yard);
  vec3 light = face * uGround * (.62 + broad * .5) + face * burnOn(vAt, vec3(0., 1., 0.));
  gl_FragColor = vec4(hazed(light, vTo), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export const BLOCK_VERTEX = `
attribute float own;
varying vec3 vAt, vTo, vNormal_, vIn, vSize;
varying float vOwn;
void main() {
  vec4 at = instanceMatrix * vec4(position, 1.);
  vAt = at.xyz;
  vSize = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
  vIn = position * vSize;
  vNormal_ = normalize(mat3(instanceMatrix) * (normal / (vSize * vSize)));
  vOwn = own;
  vec4 world = modelMatrix * at;
  vTo = world.xyz - cameraPosition;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

export const BLOCK_FRAGMENT = `
varying vec3 vAt, vTo, vNormal_, vIn, vSize;
varying float vOwn;
uniform float uGround, uPanes, uPools;
${NOISE}
${AIR}
void main() {
  vec3 normal = normalize(vNormal_);
  float px = max(length(dFdx(vAt)), length(dFdy(vAt)));
  float top = step(.5, normal.y);
  float shade = .6 + .8 * vOwn;
  float fine = (noise(vAt * .35) - .5) * (1. - smoothstep(.6, 2., px)) + (noise(vAt * 1.9) - .5) * .6 * (1. - smoothstep(.12, .45, px));
  vec3 face = vec3(.03, .0305, .032) * shade * (1. + fine * .8);
  vec3 light = vec3(0.);
  if (top > .5) {
    // A low wall round the roof catches what light there is; and there are things on it.
    vec2 in_ = vSize.xz * .5 - abs(vIn.xz);
    float rim = min(in_.x, in_.y);
    float wide = max(.7, px * .8);
    face *= 1. + .9 * (1. - smoothstep(wide * .6, wide * 1.2, rim)) * .7 / wide;
    vec2 cell = floor(vIn.xz / 5.);
    float thing = step(.8, hash(vec3(cell, vOwn * 90.))) * (1. - smoothstep(1., 3., px));
    vec2 off = abs(fract(vIn.xz / 5.) - .5);
    face *= 1. + thing * .8 * (step(max(off.x, off.y), .33) - .5 * step(max(off.x, off.y), .42)) * step(3., rim);
    // Some long halls have glass in their roofs, and light under it.
    float hall = step(38., max(vSize.x, vSize.z)) * step(.52, fract(vOwn * 5.31));
    vec2 row = vSize.x > vSize.z ? vIn.xz : vIn.zx;
    vec2 glass = abs(fract(row / vec2(5.4, 11.)) - .5);
    float shown = mix(step(glass.x, .37) * step(glass.y, .14), .2, smoothstep(1.2, 3.4, px)) * step(4., rim);
    float some = step(.3, hash(vec3(floor(row / vec2(16.2, 11.)), vOwn * 20.)));
    light = face * uGround * .8 + mix(vec3(1., .66, .34), vec3(.66, .84, .95), step(.5, fract(vOwn * 9.1))) * hall * shown * some * .2 * uPanes;
  } else {
    // The street's lamps light the foot of its walls. A wall seen edge-on may be sampled outside itself, and so below its foot.
    float up = max(0., vIn.y);
    float lit = .35 + .65 * step(.3, fract(vOwn * 7.13));
    light = face * uGround * (.42 + .16 * normal.x);
    light += face * vec3(1., .6, .3) * exp(-up * .14) * lit * 1.6 * uPools;
    // Panes in rows, and here and there one lit.
    float along = abs(normal.x) > abs(normal.z) ? vAt.z : vAt.x;
    vec2 pane = vec2(along / 2.7, up / 3.3);
    vec2 in_ = abs(fract(pane) - .5);
    float some = smoothstep(.75, .1, fract(vOwn * 3.77));
    float on = step(1. - .26 * some, hash(vec3(floor(pane), vOwn * 50.)));
    float near = 1. - smoothstep(.7, 1.9, px);
    float shown = step(in_.x, .3) * step(in_.y, .27) * on * near + .26 * some * .32 * (1. - near);
    light += mix(vec3(1., .58, .27), vec3(.8, .86, .8), step(.8, fract(vOwn * 13.7))) * shown * .34 * uPanes * step(2.5, up);
  }
  light += face * burnOn(vAt, normal);
  gl_FragColor = vec4(hazed(light, vTo), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** A lamp's colour by its number: from deep yellow by pale to cold white, and red under nothing. */
const HUE = `
vec3 hueOf(float hue) {
  vec3 light = mix(vec3(1., .5, .17), vec3(.95, .85, .66), clamp(hue, 0., 1.));
  light = mix(light, vec3(.62, .8, 1.), clamp(hue - 1., 0., 1.));
  return mix(light, vec3(1., .1, .05), step(hue, -.01));
}`;

/** A lamp is a small round light, never finer than a set size on the picture, but as much fainter then. */
export const LAMP_VERTEX = `
attribute vec4 look;
uniform float uTall, uLeast, uHaze, uSeconds;
varying vec3 vLight;
${HUE}
void main() {
  vec4 world = modelMatrix * vec4(position + vec3(look.z, 0., look.w) * uSeconds, 1.);
  float far = length(world.xyz - cameraPosition);
  gl_Position = projectionMatrix * viewMatrix * world;
  float size = 1.5 * uTall * projectionMatrix[1][1] * .5 / gl_Position.w;
  float drawn = clamp(size, uLeast, 60.);
  float share = min(1., size / drawn);
  // One that is finer than it may be drawn keeps most of its light: the eye finds lamps a long way off.
  vLight = hueOf(look.y) * look.x * pow(share, .75) * exp(-pow(far * uHaze, 1.25) * 1.15);
  // In a small picture each covers more of it: at full strength they would flicker all over it.
  vLight *= min(1., pow(uTall / 720., 1.25));
  // The nearer they are the faster they go by: at full strength, rows of them would flicker.
  vLight *= mix(.12, 1., smoothstep(260., 1500., far)) * smoothstep(7., 30., far);
  gl_PointSize = drawn * 2.;
}`;

export const LAMP_FRAGMENT = `
uniform float uLamps;
varying vec3 vLight;
void main() {
  float d = length(gl_PointCoord - .5) * 2.;
  float light = pow(max(0., 1. - d), 1.5);
  gl_FragColor = vec4(vLight * light * 2.6 * uLamps, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** The light a lamp throws round it on the ground: it is what lies there, seen by it. */
export const POOL_VERTEX = `
attribute vec4 pool;
attribute vec3 goes;
varying vec2 vIn;
varying vec3 vLight;
uniform float uHaze, uSeconds;
${HUE}
void main() {
  vIn = position.xz;
  vec4 world = modelMatrix * vec4(position.x * pool.z + pool.x + goes.y * uSeconds, .12, position.z * pool.z + pool.y + goes.z * uSeconds, 1.);
  float far = length(world.xyz - cameraPosition);
  vLight = hueOf(goes.x) * pool.w * exp(-pow(far * uHaze, 1.25));
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

export const POOL_FRAGMENT = `
uniform float uPools;
varying vec2 vIn;
varying vec3 vLight;
void main() {
  float d = dot(vIn, vIn);
  if (d > 1.) discard;
  float light = (1. - d) * (1. - d) / (1. + d * 9.);
  gl_FragColor = vec4(vLight * light * 5.5 * uPools, 1.);
}`;

/** Under the cloud: its base, dark, and paler where there is light below it; and the haze along the horizon. */
export const DOME_FRAGMENT = `
varying vec3 vWay;
${NOISE}
${AIR}
void main() {
  vec3 way = normalize(vWay);
  vec3 light = hazeAt(way);
  float up = max(0., way.y);
  vec2 at = way.xz / (up + .08);
  float n = noise(vec3(at * .9, 2.)) * .6 + noise(vec3(at * 2.3, 5.)) * .3 + noise(vec3(at * 5.1, 7.)) * .15;
  light *= mix(1., .5 + .95 * n, smoothstep(.0, .1, up));
  gl_FragColor = vec4(light, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** One thin upright line, far off: it goes up into the cloud, and is lost there. */
export const MAST_FRAGMENT = `
varying vec3 vAt, vTo;
${AIR}
void main() {
  vec3 way = normalize(vTo);
  float up = vAt.y;
  float lost = smoothstep(.55, 1., up / 3400.);
  vec3 light = mix(hazeAt(way) * .2, hazeAt(way), max(lost, .1));
  gl_FragColor = vec4(light, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
