import { AfterimagePass } from 'three/addons/postprocessing/AfterimagePass.js';

/**
 * What is on the screen is brighter in number than in light: they are mixed
 * as light. The faint end of a trail is cut off, which over black would show for long.
 */
const MIX = `
uniform float damp;
uniform sampler2D tOld;
uniform sampler2D tNew;
varying vec2 vUv;
void main() {
  vec3 was = texture2D(tOld, vUv).rgb;
  vec3 now = texture2D(tNew, vUv).rgb;
  vec3 light = now * now;
  vec3 both = mix(light, was * was, damp);
  gl_FragColor = vec4(damp > 0. ? sqrt(max(min(both, light), both - .006)) : now, 1.);
}`;

/** How much is left of a picture `ms` after it, where it lingers for `lasts`. */
export const leftOf = (lasts: number, ms: number): number =>
  lasts > 0 && ms > 0 ? Math.exp(-ms / lasts) : 0;

/** A last pass that lays each picture over what is left of the one before. */
export class LingerPass extends AfterimagePass {
  constructor() {
    super(0);
    this.compFsMaterial.fragmentShader = MIX;
    this.enabled = false;
  }

  /** So much of the last picture stays in the next, or null for a pass that does nothing. After that, nothing is left of what it saw before. */
  keep(share: number | null): void {
    this.damp = this.enabled && share !== null ? share : 0;
    this.enabled = share !== null;
  }
}
