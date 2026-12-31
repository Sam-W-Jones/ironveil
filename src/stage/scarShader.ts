/**
 * The shapes of the marks a fight leaves on the floor, drawn in the
 * fragment shader so that a thousand of them cost one call. Each mark is a
 * square, laid flat and turned. It holds a factor that the floor under it is
 * multiplied by: under 1 darkens, over 1 lightens. So it is as dark or as
 * pale as the floor's own light makes it, and no brighter than that.
 */

/** The kinds of mark, as the shader numbers them. */
export const KIND = {
  scorch: 0,
  pock: 1,
  grit: 2,
  plate: 3,
  shard: 4,
  crack: 5,
  gouge: 6,
  tread: 7,
} as const;

export const VERTEX = `
attribute vec3 middle, across, along;
attribute vec4 tint, shape;
attribute vec3 timing;
varying vec2 vAt;
// One value for the whole mark. Blended, it would differ in its last digit from pixel to pixel
// under a camera that sees with depth, and the hashes below would make noise of that.
flat varying vec4 vTint;
flat varying vec4 vShape;
flat varying vec3 vTiming;
void main() {
  vAt = position.xy;
  vTint = tint;
  vShape = shape;
  vTiming = timing;
  vec3 place = middle + across * position.x + along * position.y;
  gl_Position = projectionMatrix * viewMatrix * vec4(place, 1.);
}`;

export const FRAGMENT = `
uniform float uNow;
uniform float uFadeOut;
varying vec2 vAt;
flat varying vec4 vTint;
flat varying vec4 vShape;
flat varying vec3 vTiming;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y);
}
float triangle(vec2 p, vec2 a, vec2 b, vec2 c) {
  vec2 e0 = b - a, e1 = c - b, e2 = a - c;
  vec2 v0 = p - a, v1 = p - b, v2 = p - c;
  vec2 p0 = v0 - e0 * clamp(dot(v0, e0) / dot(e0, e0), 0., 1.);
  vec2 p1 = v1 - e1 * clamp(dot(v1, e1) / dot(e1, e1), 0., 1.);
  vec2 p2 = v2 - e2 * clamp(dot(v2, e2) / dot(e2, e2), 0., 1.);
  float s = sign(e0.x * e2.y - e0.y * e2.x);
  vec2 d = min(min(vec2(dot(p0, p0), s * (v0.x * e0.y - v0.y * e0.x)),
                   vec2(dot(p1, p1), s * (v1.x * e1.y - v1.y * e1.x))),
               vec2(dot(p2, p2), s * (v2.x * e2.y - v2.y * e2.x)));
  return -sqrt(d.x) * sign(d.y);
}

// How dark a scorch is at p, and a faint pale ring just beyond its edge.
vec2 scorch(vec2 p, float seed, float variant) {
  vec2 q = p;
  if (variant > 0.5 && variant < 1.5) q *= vec2(0.7, 1.2);
  float d = length(q);
  vec2 way = q / max(d, 1e-4);
  // The edge wanders with the way round, so no two sides are alike.
  float edge = 0.62 + 0.2 * (noise(way * 1.8 + seed) + noise(way * 3.7 - seed) * 0.5) - 0.1;
  float body = 1. - smoothstep(edge * 0.3, edge, d);
  if (variant > 1.5 && variant < 2.5) {
    // Streaks thrown outward from a splash.
    float ray = noise(vec2(atan(q.y, q.x) * 2.2 + seed, seed));
    body = max(body, ray * ray * (1. - smoothstep(0.2, 0.95, d)) * 0.8);
  } else if (variant > 2.5) {
    // Two blots that ran into each other.
    float d2 = length(q - vec2(0.3, -0.22));
    body = max(body, (1. - smoothstep(0.12, 0.42, d2)) * 0.9);
  }
  body *= 0.68 + 0.5 * noise(p * 3.4 + seed * 1.7);
  body *= body * 0.6 + 0.4;
  float ring = smoothstep(edge - 0.08, edge, d) * (1. - smoothstep(edge, edge + 0.1, d));
  ring *= 0.4 + noise(way * 5. + seed);
  return vec2(clamp(body, 0., 1.), ring);
}

// One jagged line of a broken floor, out from its middle along 'way': how deep it is at p, and how pale its lip.
vec2 crackLine(vec2 p, vec2 way, float from, float far, float seed, float px) {
  float along = dot(p, way) - from;
  if (along < 0. || along > far) return vec2(0.);
  float off = p.x * way.y - p.y * way.x;
  // It leans one way and then the other, more the farther it goes.
  off += (noise(vec2(along * 6., seed)) - 0.5) * 0.2 * min(1., along * 3.) + (noise(vec2(along * 24., seed + 7.)) - 0.5) * 0.05;
  float share = along / far;
  float wide = 0.011 * (1. - share) * (0.6 + 0.8 * noise(vec2(along * 9., seed + 3.))) + 0.002;
  float seen = min(1., wide / px);
  float deep = (1. - smoothstep(wide, wide + px, abs(off))) * seen;
  float lip = (1. - smoothstep(0., px + 0.02, abs(off - wide - 0.012))) * seen * (1. - share);
  return vec2(deep, lip);
}

// How deep a broken floor is cracked at p, and how pale the broken edges are.
vec2 cracks(vec2 p, float seed) {
  float d = length(p);
  float px = max(fwidth(p.x) + fwidth(p.y), 0.002) * 0.7;
  vec2 sum = vec2(0.);
  for (int i = 0; i < 9; i++) {
    float k = float(i);
    float turn = (k + 0.75 * hash(vec2(k, seed))) / 9. * 6.2832;
    vec2 way = vec2(cos(turn), sin(turn));
    float far = 0.42 + 0.56 * hash(vec2(seed, k + 1.));
    sum = max(sum, crackLine(p, way, 0.02, far, seed + k * 13., px));
    // Most of them part in two on their way.
    float fork = far * (0.3 + 0.3 * hash(vec2(k, seed + 2.)));
    float bend = (hash(vec2(k + 4., seed)) < 0.5 ? -1. : 1.) * (0.5 + 0.4 * hash(vec2(seed, k + 9.)));
    vec2 side = vec2(cos(turn + bend), sin(turn + bend));
    sum = max(sum, crackLine(p - way * fork, side, 0., far * 0.5, seed + k * 29., px));
  }
  // The middle is crushed to grit.
  float crushed = (1. - smoothstep(0.03, 0.2 + 0.1 * noise(p * 9. + seed), d)) * (0.3 + 0.6 * noise(p * 22. + seed));
  return vec2(max(sum.x, crushed), sum.y);
}

void main() {
  float since = uNow - vTiming.x;
  if (since <= 0.) discard;
  float settle = vTiming.z > 0. ? smoothstep(0., vTiming.z, since) : 1.;
  float fade = settle * (1. - smoothstep(0., uFadeOut, uNow - vTiming.y));
  float kind = vShape.x;
  float seed = vShape.y;
  float strength = vShape.z * fade;
  vec3 factor = vec3(1.);
  float d = length(vAt);
  if (kind < 0.5) {
    vec2 s = scorch(vAt, seed, vShape.w);
    factor = vec3(1. - strength * s.x + vTint.a * fade * s.y);
  } else if (kind < 1.5) {
    float rough = 0.8 + 0.4 * noise(vAt * 4. + seed);
    float hole = 1. - smoothstep(0.3, 0.55, d * rough);
    float rim = smoothstep(0.45, 0.62, d * rough) * (1. - smoothstep(0.62, 0.95, d));
    factor = vec3(1. - strength * hole + 0.35 * strength * rim);
  } else if (kind < 2.5) {
    float dark = 0.;
    float pale = 0.;
    for (int i = 0; i < 6; i++) {
      float k = float(i);
      vec2 c = (vec2(hash(vec2(k, seed)), hash(vec2(seed, k + 3.))) - 0.5) * 1.5;
      float r = 0.1 + 0.12 * hash(vec2(k + 7., seed));
      float spot = 1. - smoothstep(r * 0.4, r, length(vAt - c));
      if (i < 4) dark = max(dark, spot); else pale = max(pale, spot);
    }
    factor = vec3(1. - strength * dark + 0.4 * strength * pale);
  } else if (kind < 3.5) {
    // A plate: a flat, slightly rounded slab, paler at its edge, with a dark seam round it.
    vec2 a = abs(vAt);
    vec2 over = a - (1. - 0.2);
    float sd = (length(max(over, 0.)) + min(max(over.x, over.y), 0.) - 0.2) * 0.5;
    float w = max(fwidth(sd), 1e-3);
    float body = 1. - smoothstep(-w, w, sd);
    float lit = 0.86 + 0.16 * noise(vAt * 2.5 + seed) + 0.1 * vAt.x * (hash(vec2(seed, 1.)) - 0.5);
    lit += 0.15 * smoothstep(-0.12, -0.02, sd);
    vec3 plate = vTint.rgb * lit;
    float seam = (1. - body) * (1. - smoothstep(0., 0.1 + w, sd));
    factor = mix(vec3(1.), plate, body * fade);
    factor = mix(factor, vec3(1. - 0.3 * strength), seam * fade);
  } else if (kind > 6.5) {
    // The mark of a track: bars across the way it went, worn away in places. With no bars, a scrape.
    float wear = 0.45 + 0.8 * noise(vAt * vec2(2., 3.) + seed);
    float edge = 1. - smoothstep(0.8, 1., abs(vAt.x));
    float ends = 1. - smoothstep(0.94, 1., abs(vAt.y));
    float bars = abs(fract((vAt.y * 0.5 + 0.5) * vShape.w) - 0.5) * 2.;
    float bar = vShape.w > 0.5
      ? smoothstep(0.3, 0.6, bars) * 0.8 + 0.2
      : 0.3 + 0.7 * smoothstep(0.5, 0.8, noise(vec2(vAt.x * 5. + seed, vAt.y * 0.4)));
    float gone = 1. - smoothstep(0., uFadeOut * 3., uNow - vTiming.y);
    factor = vec3(1. - vShape.z * settle * gone * bar * wear * edge * ends);
  } else if (kind > 4.5 && kind < 5.5) {
    vec2 broken = cracks(vAt, seed);
    // The dust of it lies pale between the lines.
    float pale = (1. - smoothstep(0.1, 0.8, d)) * max(0., noise(vAt * 7. + seed) - 0.35);
    factor = vec3(1. - strength * broken.x + strength * (0.35 * broken.y + 0.2 * pale) * (1. - broken.x));
  } else if (kind > 5.5) {
    // Scratches drawn along the way something slid: only as far as it has come.
    float come = vAt.y * 0.5 + 0.5;
    if (vTiming.z > 0. && come > since / vTiming.z) discard;
    float lines = noise(vec2(vAt.x * 9. + seed, vAt.y * 1.3 + seed)) * 0.7 + noise(vec2(vAt.x * 24. - seed, vAt.y * 2.1)) * 0.5;
    float body = smoothstep(0.42, 0.75, lines) * (1. - smoothstep(0.55, 1., abs(vAt.x)));
    body *= smoothstep(0., 0.12, come) * (1. - smoothstep(0.96, 1., come));
    float left = 1. - smoothstep(0., uFadeOut, uNow - vTiming.y);
    factor = vec3(1. - vShape.z * left * body + 0.12 * left * (1. - smoothstep(0.3, 1., abs(vAt.x))) * noise(vAt * vec2(5., 14.)));
  } else {
    // A shard: a sliver with three corners that are never twice the same.
    vec2 a = vec2(-0.85, -0.55) + 0.25 * vec2(hash(vec2(seed, 2.)), hash(vec2(seed, 3.)));
    vec2 b = vec2(0.9, -0.15) + 0.2 * vec2(hash(vec2(seed, 4.)), hash(vec2(seed, 5.)));
    vec2 c = vec2(-0.15, 0.85) - 0.3 * vec2(hash(vec2(seed, 6.)), hash(vec2(seed, 7.)));
    float sd = triangle(vAt, a, b, c);
    float w = max(fwidth(sd), 1e-3);
    float body = 1. - smoothstep(-w, w, sd);
    float lit = 0.8 + 0.3 * noise(vAt * 3. + seed) + 0.16 * smoothstep(-0.14, -0.02, sd);
    float seam = (1. - body) * (1. - smoothstep(0., 0.14 + w, sd));
    factor = mix(vec3(1.), vTint.rgb * lit, body * fade);
    factor = mix(factor, vec3(1. - 0.3 * strength), seam * fade);
  }
  if (abs(factor.r - 1.) + abs(factor.g - 1.) + abs(factor.b - 1.) < 0.004) discard;
  gl_FragColor = vec4(factor, 1.);
  // The floor under it is as the screen holds it: with the output's encoding.
  #include <colorspace_fragment>
}`;
