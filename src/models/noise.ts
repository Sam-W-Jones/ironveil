/**
 * Smooth 3D noise from 0 to 1, as a GLSL function `ns(vec3)`: the wear on
 * the armour, the ragged edge of a burn and the grain of the studio's floor.
 */
export const NOISE_GLSL = `
float h3(vec3 p) {
  p = fract(p * .3183 + .1);
  p *= 17.;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float ns(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3. - 2. * f);
  return mix(
    mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x),
        mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x),
        mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}`;
