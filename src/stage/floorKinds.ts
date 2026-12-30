import type { PlaceId } from '../data/modelIds';
import { NOISE_GLSL } from '../models/noise';

/** The most blocks that can darken the floor round them: GLSL needs a fixed size. */
export const MOST_BLOCKS = 48;

/** What every floor's shader starts with. It works in room pixels, so it lines up with what stands on it. */
const HEAD = `
varying vec2 vP;
uniform vec2 uSize;
uniform vec3 uBase, uLit, uSeam, uEye;
uniform float uRadius, uPlate, uSeams, uGrain, uSheen, uEdge, uMarks, uPixel;
uniform vec4 uArms;
uniform vec4 uBlocks[${MOST_BLOCKS}];
uniform int uCount;
${NOISE_GLSL}
/** One point of a floor. */
struct Ground {
  float tone;    // How light it is, as a multiple of the floor's own colour.
  float groove;  // How far down a seam it is, from 0 to 1.
  float height;  // In room pixels. Only its slope is used, to catch the light.
  vec2 tilt;     // A slope of its own, too gentle to have a height.
  float polish;  // How much of the lamp it mirrors...
  vec2 rough;    // ...and how far that spreads, across the room and down it.
};
float h2(vec2 p) { return h3(vec3(p, 3.7)); }
float cloud(vec2 p, float seed) { return ns(vec3(p, seed)); }
// A line of half this width either side of d = 0, smoothed over a pixel.
float line(float d, float wide) { return 1. - smoothstep(wide - uPixel * .7, wide + uPixel * .7, abs(d)); }
// Cuts x into bays of uneven widths, \`size\` on average: where this one starts and ends, and its number.
float jointAt(float k, float size, float seed) { return (k + .2 + .6 * h2(vec2(k, seed))) * size; }
vec3 bay(float x, float size, float seed) {
  float k = floor(x / size);
  float here = jointAt(k, size, seed);
  return x < here
    ? vec3(jointAt(k - 1., size, seed), here, k - 1.)
    : vec3(here, jointAt(k + 1., size, seed), k);
}`;

/** Large poured slabs, sawn here and there, with worn lanes from door to door and a drain. */
const CONCRETE = `
const float HALF = 46.;
// How far out of the lanes p is. They cross in the middle, with rounded corners.
float laneAt(vec2 p, bool along, bool down) {
  vec2 q = abs(p) - HALF;
  const float R = 26.;
  if (along && down) return R - length(max(R - q, 0.));
  if (along) return q.y;
  if (down) return q.x;
  return length(max(q + R, 0.)) + min(max(q.x, q.y) + R, 0.) - R;
}
Ground ground(vec2 p) {
  vec3 across = bay(p.x, uPlate * 3.1, 1.), down = bay(p.y, uPlate * 2.9, 2.);
  vec2 slab = vec2(across.z, down.z);
  vec2 low = vec2(across.x, down.x), high = vec2(across.y, down.y);
  vec2 edge = min(p - low, high - p);
  float joint = min(edge.x, edge.y);
  float broad = cloud(p * .0045, 1.), blot = cloud(p * .021, 2.), fine = cloud(p * .4, 3.);
  // Here and there the lip of a joint has broken away.
  float broken = joint > 8. ? 0. : smoothstep(.78, .86, cloud(p * .03, 4.)) * (1.5 + 3. * cloud(p * .14, 5.));
  float chip = broken * line(joint, broken);
  float seam = line(joint, 1.);
  // One slab in two has a saw cut across its longer way.
  vec2 span = high - low;
  float saw = span.x > span.y ? p.x - (low.x + high.x) * .5 : p.y - (low.y + high.y) * .5;
  float cut = h2(slab + 5.) > .5 ? line(saw, .5) * .5 : 0.;

  Ground g;
  g.tone = .94 + .12 * h2(slab);
  g.tone *= mix(1., .66 + .42 * broad + .2 * blot + .1 * fine, uGrain);
  // Dirt gathers along the joints.
  g.tone *= (1. - .1 * exp(-joint / 10.)) * (1. - .22 * min(chip, 1.));

  vec2 q = p - uSize * .5;
  bool along = q.x < 0. ? uArms.x > 0. : uArms.y > 0.;
  bool downward = q.y < 0. ? uArms.z > 0. : uArms.w > 0.;
  float lane = laneAt(q, along, downward);
  float worn = lane > 4. ? 0. : cloud(p * .035, 6.) * .55 + cloud(p * .16, 7.) * .45;
  float bare = smoothstep(.3, .5, worn);
  // A bar across each lane, a little way in from its door.
  vec2 from = abs(abs(q) - uSize * .5 + 98.);
  float bar = along && abs(q.y) < HALF - 9. && from.x < 20. ? line(from.x, 4.)
    : downward && abs(q.x) < HALF - 9. && from.y < 20. ? line(from.y, 4.) : 0.;
  float paint = max(line(lane, 2.4), bar) * bare;
  // Wheels have rubbed two tracks along each lane.
  float track = max(
    along && abs(q.y) < HALF ? 1. - smoothstep(5., 17., abs(abs(q.y) - HALF * .5)) : 0.,
    downward && abs(q.x) < HALF ? 1. - smoothstep(5., 17., abs(abs(q.x) - HALF * .5)) : 0.);
  g.tone *= 1. - uMarks * .16 * track * (.4 + broad);
  g.tone += uMarks * paint * (1.15 + .4 * fine);

  // The drain: a slot between two steel lips, with damp round it.
  float drain = p.y - uSize.y * .5 - min(uSize.y * .27, 250.);
  float slot = line(drain, 1.7), lip = line(abs(drain) - 3.6, .8);
  float damp = exp(-abs(drain) / 30.) * smoothstep(.35, .7, cloud(vec2(p.x * .012, p.y * .02), 9.));
  g.tone *= 1. - .2 * damp;
  g.tone += uMarks * .3 * lip;
  g.groove = max(max(seam, cut), slot);
  g.height = -1.3 * smoothstep(2.6 + broken, .6 + broken * .7, joint) + .35 * fine * uGrain;
  g.tilt = (vec2(h2(slab + 1.), h2(slab + 2.)) - .5) * .05;
  g.polish = .3 + .5 * broad + .5 * damp + .5 * track;
  g.rough = vec2(.42);
  return g;
}`;

/** Long steel plates that run one way, lapped and bolted, with rails let in across them and oil on them. */
const STEEL = `
Ground ground(vec2 p) {
  vec3 plate = bay(p.x, uPlate * 1.9, 3.);
  // Each laps over the next by a strip, held down by bolts.
  float past = p.x - plate.x;
  const float LAP = 15.;
  float strip = step(past, LAP);
  float along = p.y + 40. * h2(vec2(plate.z, 6.));
  float bolt = line(length(vec2(past - LAP * .5, mod(along, 76.) - 38.)), 2.4);
  // A weld runs across it somewhere.
  float weld = p.y - uSize.y * (.12 + .76 * h2(vec2(plate.z, 8.)));
  float bead = line(weld, 1.6) * (1. - strip);

  float broad = cloud(p * .006, 1.), blot = cloud(p * .025, 2.), fine = cloud(p * .3, 3.);
  float brushed = cloud(vec2(p.x * .5, p.y * .02), 4.);

  // Two rails, each in a slot of its own.
  float off = abs(p.y - uSize.y * .5 - min(uSize.y * .22, 190.)) - 34.;
  float slot = line(off, 4.2), rail = line(off, 2.);
  // Oil has dripped between the rails, and hardly anywhere else.
  float spilt = cloud(p * vec2(.014, .02), 5.) * .75 + cloud(p * .055, 6.) * .25 + .26 * exp(-off * off / 900.) - .2;
  float stain = smoothstep(.5, .78, spilt), oil = smoothstep(.68, .74, spilt);

  Ground g;
  g.tone = .92 + .16 * h2(vec2(plate.z, 9.));
  g.tone *= mix(1., .7 + .3 * broad + .16 * blot + .1 * fine + .22 * brushed, uGrain);
  g.tone *= 1. + uMarks * (.2 * strip - .6 * bolt + .5 * bead - .4 * stain - .25 * oil);
  g.tone += uMarks * rail * (1. + brushed);
  g.groove = max(line(past, .9) * (1. - slot), slot * (1. - rail));
  // The strip stands proud, so its far edge catches the light or loses it.
  g.height = .9 * smoothstep(LAP + 1., LAP - 1., past) + .5 * bead + 1.2 * rail + .5 * bolt;
  g.tilt = (vec2(h2(vec2(plate.z, 1.)), h2(vec2(plate.z, 2.))) - .5) * vec2(.12, .1);
  g.polish = (.6 + .6 * broad) * (.8 + .4 * brushed) + .5 * oil;
  // The brushing spreads the light across the plates, and hardly along them.
  g.rough = mix(vec2(.6, .17), vec2(.2, .13), oil);
  return g;
}`;

/** Dark stone, close to polished and cracked, with old cable runs over it. */
const STONE = `
// The pieces it has cracked into: how far the nearest crack is, and which piece this is.
vec3 pieces(vec2 p) {
  vec2 cell = floor(p), mine = cell, at = vec2(9.), beside = vec2(9.);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 c = cell + vec2(x, y);
    vec2 o = c + vec2(h2(c), h2(c + 31.)) - p;
    if (dot(o, o) < dot(at, at)) { beside = at; at = o; mine = c; }
    else if (dot(o, o) < dot(beside, beside)) beside = o;
  }
  // Halfway between the two nearest middles. It is only exact close to a crack, and is only used there.
  return vec3(dot(.5 * (at + beside), normalize(beside - at)), mine);
}
// Cables lying slack side by side, \`off\` from the middle of their run: how light, and how much they cover.
vec2 cables(float off, float way, float seed) {
  float lit = .5, over = 0.;
  for (int i = 0; i < 3; i++) {
    float k = float(i) - 1.;
    float d = off - k * 8.5 - 13. * (cloud(vec2(way * .008, k * 7.), seed) - .5);
    float inside = line(d, 3.2);
    // Each is round: it catches the light on the side toward you, and its shadow falls behind.
    lit = mix(lit, .42 + 1.5 * exp(-(d - 1.2) * (d - 1.2) * .9), inside);
    over = max(over, max(inside, .8 * exp(-abs(d + 3.) / 5.)));
  }
  return vec2(lit, over);
}
Ground ground(vec2 p) {
  float broad = cloud(p * .005, 1.), blot = cloud(p * .018, 2.), fine = cloud(p * .09, 14.);
  float size = uPlate * 3.;
  vec2 bent = p + 34. * (vec2(cloud(p * .012, 3.), cloud(p * .012, 4.)) - .5)
    + 9. * (vec2(cloud(p * .07, 5.), cloud(p * .07, 6.)) - .5);
  vec3 piece = pieces(bent / size);
  float crack = piece.x * size;
  float open = smoothstep(.36, .6, cloud(p * .007, 7.));
  float seam = line(crack, .6 + 1.1 * open) * (.45 + .55 * open);

  float runAt = p.y - uSize.y * .5 + min(uSize.y * .24, 210.) + 44. * (cloud(vec2(p.x * .0035, 1.), 9.) - .5);
  vec2 cable = abs(runAt) < 40. ? cables(runAt, p.x, 10.) : vec2(0.);
  // Clamps hold them down, unevenly spaced.
  vec3 held = bay(p.x, 260., 11.);
  float grip = line(p.x - held.x - 4., 2.4) * line(runAt, 17.);

  Ground g;
  g.tone = .9 + .2 * h2(piece.yz);
  g.tone *= mix(1., .42 + .5 * broad + .26 * blot + .4 * fine, uGrain);
  // Pale veins, so that even a whole piece has something to pass over.
  float vein = abs(cloud(bent * .0065, 12.) - .5) + .02 * fine;
  g.tone += uMarks * smoothstep(.026, .006, vein) * (.44 + .4 * blot);
  g.tone = mix(g.tone, cable.x, cable.y * uMarks);
  g.tone = mix(g.tone, 1.7, grip * uMarks) * (1. - .6 * uMarks * line(p.x - held.x - 7.6, 1.4) * line(runAt, 18.));
  g.groove = seam * (1. - cable.y);
  g.height = -1.1 * smoothstep(2.8, .6, crack) * (.35 + .65 * open);
  g.tilt = (vec2(h2(piece.yz + 1.), h2(piece.yz + 2.)) - .5) * .3 + .06 * (vec2(broad, blot) - .5);
  g.polish = (.75 + .7 * smoothstep(.3, .7, broad)) * (1. - .8 * cable.y);
  g.rough = vec2(.25);
  return g;
}`;

/** The light on it: one soft pool, what the edges catch, and a sheen where the floor mirrors the lamp over it. */
const TAIL = `
// The tone mapping crushes dark colours toward black and blue. This undoes it
// ahead of time, so the floor shows in the very colours it was given.
vec3 untoned(vec3 c) {
  float least = min(c.r, min(c.g, c.b));
  return c + (least < .04 ? .4 * sqrt(max(least, 0.)) : least + .04) - least;
}
float outside(vec2 p, vec4 r) { return length(max(abs(p - r.xy) - r.zw, 0.)); }
void main() {
  vec2 p = vP;
  Ground g = ground(p);
  vec2 slope = g.tilt + vec2(dFdx(g.height) / dFdx(p.x), dFdy(g.height) / dFdy(p.y));
  vec2 away = p - uSize * .5;
  float reach = dot(away / vec2(1.25, 1.), away / vec2(1.25, 1.)) / (uRadius * uRadius);
  float pool = .66 * exp(-reach * 2.4) + .34 * exp(-reach * .45);
  vec3 colour = mix(uBase, uLit, pool) * g.tone;
  // Toward the key light, which stands to the left and in front: see fightLights.ts.
  colour *= 1. + uEdge * clamp(dot(-slope, vec2(-.63, .78)), -.45, .8);
  colour = mix(colour, uSeam, g.groove * uSeams);
  // The lamp hangs a little behind the middle, so that what the floor mirrors of it lies near the pool's.
  vec3 lamp = normalize(vec3(-away + vec2(-40., -150.), 260.));
  vec3 halfway = lamp + uEye;
  vec2 miss = (halfway.xy / halfway.z + slope) / g.rough;
  colour += uLit * uSheen * g.polish * exp(-dot(miss, miss)) * (1. - g.groove);
  // The corners where blocks meet the floor are darker.
  float shade = 1.;
  for (int i = 0; i < uCount; i++) shade *= mix(.42, 1., smoothstep(0., 30., outside(p, uBlocks[i])));
  gl_FragColor = vec4(untoned(colour * shade), 1.);
}`;

/** How each kind of place's floor is painted: a fragment shader, run once as the room is built. */
export const FLOOR_KINDS: Readonly<Record<PlaceId, string>> = {
  yards: HEAD + CONCRETE + TAIL,
  halls: HEAD + STEEL + TAIL,
  deep: HEAD + STONE + TAIL,
};
