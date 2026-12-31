import { NOISE, SLOPED } from './noise';

export const SKY_VERTEX = `
varying vec3 vWay;
void main() {
  vWay = position;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.);
}`;

/** The planet's face, where the line of sight meets it: cloud in relief under a low sun, and on its dark side the lights between. */
const FACE = `
// Each finer grain is turned from the one before, or they would line up in rows.
const mat3 ROUND = mat3(.36, .48, -.8, -.8, .6, 0., .48, .64, .6);
vec3 face(vec3 ground, float day) {
  float px = max(length(dFdx(ground)), length(dFdy(ground)));
  // Broad slow swirls drag the rest of it round.
  vec3 at = ground + .026 * vec3(noise(ground * 15.), noise(ground * 15. + 31.), noise(ground * 15. + 57.)) - .013;
  float f = 9., size = .5, steep = 4.5, sum = 0., fine = 0.;
  // Where the cloud is rough, and where it is smooth.
  float rough = .35 + 1.1 * noise(ground * 46. + 17.);
  mat3 turn = mat3(1.);
  vec3 slope = vec3(0.);
  for (int i = 0; i < 9; i++) {
    // What is finer than a pixel is left out: it would only flicker.
    float seen = 1. - smoothstep(.25, .7, px * f);
    if (seen <= 0.) break;
    vec4 n = sloped(turn * at * f + float(i) * 7.3 + vec3(0., 0., uTime * .002 * float(i)));
    float much = (n.x * 2. - 1.) * size * seen;
    if (i > 2) much *= rough;
    sum += much;
    if (i > 2) fine += much;
    slope += n.yzw * turn * steep * seen * (i > 2 ? rough : 1.);
    f *= 2.35;
    size *= .48;
    steep *= .84;
    turn = ROUND * turn;
  }
  float cover = smoothstep(-.02, .3, sum * 1.25 + fine * .8 + uCover * 2. - 1.);
  slope -= ground * dot(slope, ground);
  float tilt = -dot(slope, uSun) * .075 * uRelief;
  // The sun is low: what leans to it is lit, and what leans away is in its own shade.
  float dusk = smoothstep(-.1, .16, day);
  float lit = dusk * smoothstep(-.35, 1.1, tilt + day * 2.2);
  float body = clamp(.62 + tilt * .3 + fine * .8, .15, 1.2);
  vec3 cold = vec3(.034, .05, .078) * (.42 + .58 * dusk);
  vec3 cloud = cold * body + mix(vec3(.4, .19, .12), vec3(.56, .43, .35), smoothstep(.2, 1., dusk)) * lit * .85;
  vec3 land = vec3(.0035, .006, .0105) * (1. + sum) + vec3(.02, .024, .03) * dusk;
  float night = (1. - smoothstep(.04, .17, day)) * uCities;
  if (night > 0. && cover < .98) land += towns(at, px) * night;
  return mix(land, cloud, clamp(cover * uCloud * 2., 0., 1.) * (.86 + .14 * smoothstep(0., .5, cover)));
}`;

/** The lights on its dark side: a glow where many live, and in it single lamps, finer and finer the nearer it is. */
const TOWNS = `
vec3 towns(vec3 at, float px) {
  float many = noise(at * 21. + 9.) * .5 + noise(at * 57. + 3.) * .28 + noise(at * 140.) * .15 + noise(at * 410.) * .11;
  many = smoothstep(.5, .8, many);
  if (many <= 0.) return vec3(0.);
  float glow = many * many * (.05 + .5 * pow(noise(at * 330. + 4.), 5.));
  float lamps = 0., webs = 0., g = 260.;
  for (int i = 0; i < 8; i++) {
    // Only grains that are neither finer than the picture nor so coarse that they would be seen for blots.
    float cell = px * g;
    float shown = smoothstep(.02, .06, cell) * (1. - smoothstep(.13, .34, cell));
    if (shown > 0.) {
      vec3 p = at * g + float(i) * 7.3, own = floor(p);
      float seed = hash(own);
      vec3 off = fract(p) - .5 - .4 * (vec3(hash(own + 3.), hash(own + 5.), hash(own + 9.)) - .5);
      float size = .12 + .2 * fract(seed * 37.);
      lamps += step(1. - .62 * many, seed) * (1. - smoothstep(size * .25, size, length(off))) * (.35 + fract(seed * 91.)) * shown;
      float wide = max(.03, cell * .8);
      webs += (1. - smoothstep(0., wide, abs(noise(at * g * .37 + float(i) * 5.) - .5))) * .03 / wide * shown;
    }
    g *= 2.1;
  }
  return vec3(1., .6, .29) * (glow + many * lamps * .5 + many * many * webs * .1);
}`;

export const SKY_FRAGMENT = `
uniform vec3 uDown, uSun, uSide, uSunColour;
uniform vec4 uPort;
uniform float uStars, uEdge, uCloud, uGlare, uFold, uTime, uHigh, uNight, uCover, uRelief, uCities;
varying vec3 vWay;
${NOISE}
${SLOPED}
${TOWNS}
${FACE}
float stars(vec3 way) {
  vec3 p = way * 95.;
  vec3 cell = floor(p);
  float seed = hash(cell);
  if (seed < .955) return 0.;
  vec3 at = cell + .5 + .3 * (vec3(hash(cell + 3.), hash(cell + 5.), hash(cell + 9.)) - .5);
  float d = length(cross(p - at, way));
  float size = .07 + fwidth(p.x) * .7;
  return (1. - smoothstep(0., size, d)) * pow((seed - .955) / .045, 3.);
}
void main() {
  vec3 way = normalize(vWay);
  if (dot(way, uPort.xyz) < uPort.w) {
    gl_FragColor = vec4(0., 0., 0., 1.);
    return;
  }
  // How far above the planet's edge this is, in radians: below 0 is the planet.
  float over = acos(clamp(dot(way, uDown), -1., 1.)) - asin(1. / (1. + uHigh));
  float toSun = acos(clamp(dot(way, uSun), -1., 1.));
  // Along the edge, the light is where the sun is, and dies away to both sides.
  float near = exp(-toSun * toSun * 3.2);
  float wide = exp(-toSun * toSun * .9);
  vec3 light = vec3(0.);
  float soft = fwidth(over);
  float planet = 1. - smoothstep(-soft, soft, over);
  if (planet > 0.) {
    // Where the line of sight meets the ground, on a planet of radius 1.
    float far = 1. + uHigh;
    float b = dot(way, uDown) * far;
    float reach = uHigh * (2. + uHigh) / (b + sqrt(max(0., b * b - uHigh * (2. + uHigh))));
    vec3 ground = way * reach - uDown * far;
    light = face(ground, dot(ground, uSun) - uNight);
    // Haze thickens toward the edge.
    float haze = exp(over * 46.);
    light += (vec3(.05, .13, .27) * wide + vec3(.62, .3, .14) * near) * haze * uEdge * .5;
  }
  if (planet < 1.) {
    float up = max(over, 0.);
    vec3 air = vec3(1.4, .84, .52) * exp(-up * 230.) * near * 1.3
      + vec3(.2, .46, .95) * exp(-up * 95.) * (.2 + .8 * wide) * .7
      + vec3(.05, .12, .3) * exp(-up * 24.) * wide * .3;
    vec3 dark = vec3(.0035, .0045, .008);
    // One paler fold of the dark, tall and very far off.
    float along = dot(way, uSide) + .3 + .05 * sin(over * 5. + 1.);
    float pleat = .72 + .28 * sin(along * 95. + sin(over * 9.) * 1.3);
    float fold = smoothstep(.062, .02, abs(along)) * pleat;
    fold *= smoothstep(.035, .16, over) * smoothstep(.95, .4, over) * step(0., dot(way, uSun));
    dark += vec3(.72, .82, 1.) * fold * uFold;
    float lost = exp(-up * 26.) * wide;
    dark += vec3(.9, .95, 1.) * stars(way) * uStars * (1. - lost) * (1. - .75 * fold);
    light = mix(dark + air * uEdge, light, planet);
  }
  // The sun is behind the air at the planet's edge: its disc is cut by the ground.
  float disc = 1. - smoothstep(.0135, .0165, toSun);
  float glow = exp(-toSun * 46.) * 1.1 + exp(-toSun * 11.) * .3 + exp(-toSun * 3.6) * .07;
  float rays = .75 + .25 * noise(vec3(atan(way.y - uSun.y, dot(way - uSun, uSide)) * 7., 3., 1.));
  vec3 sun = uSunColour * (glow * rays + disc * 9. * (1. - planet));
  light += sun * uGlare;
  gl_FragColor = vec4(light, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
