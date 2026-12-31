import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Mesh,
  ShaderMaterial,
  Vector3,
} from 'three';
import type { Tuning } from '../../config/tuning';
import { MECH_SLOTS, type Mech } from '../../models/mech';
import type { Act } from '../acting';
import { NOISE } from '../noise';
import type { Size } from '../rider';

/** The way the air comes from: it falls straight down. */
const BELOW = new Vector3(0, -1, 0);

/** How many the sheath has round it, and down it. */
const ROUND = 40;
const ALONG = 14;

/** The air that burns round what falls through it: light on whatever is foremost, and a thin bowl of it that streams up past. */
export class Burning {
  readonly sheath: Mesh<BufferGeometry, ShaderMaterial>;

  constructor() {
    this.sheath = new Mesh(
      bowl(),
      new ShaderMaterial({
        uniforms: { uColour: { value: new Color() }, uShare: { value: 0 }, uTime: { value: 0 } },
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        blending: AdditiveBlending,
      }),
    );
    this.sheath.frustumCulled = false;
    this.sheath.renderOrder = 4;
  }

  pose(
    { heat, x, y, z, pitch }: Act,
    size: Size,
    time: number,
    { launchFall: look }: Tuning,
  ): void {
    const { sheath } = this;
    const share = heat * look.sheath;
    sheath.visible = share > 0.004;
    if (!sheath.visible) return;
    const half = size.top * 0.5;
    // Its lowest point is under its head and shoulders, which come first.
    const low = half * Math.abs(Math.cos(pitch)) + size.half * 0.5;
    sheath.position.set(x, y + half - low - 1.4, z + half * Math.sin(pitch) * 0.42);
    sheath.scale.set(size.half * 1.25, size.top * 0.92, size.half * 1.45);
    const { uniforms } = sheath.material;
    (uniforms.uColour.value as Color).set(look.airColour);
    uniforms.uShare.value = share;
    uniforms.uTime.value = time;
  }

  /** Lights what is foremost of the mech: 0 leaves it as it was. */
  light(mech: Mech, heat: number, { launchFall: look }: Tuning): void {
    for (const slot of MECH_SLOTS) {
      const skin = mech.skinOf(slot);
      if (!skin) continue;
      skin.struck = heat * look.edges;
      if (heat <= 0) continue;
      skin.setFlashColour(look.airColour, 1.5);
      skin.setStruckFrom(BELOW);
    }
  }

  dispose(): void {
    this.sheath.removeFromParent();
    this.sheath.geometry.dispose();
    this.sheath.material.dispose();
  }
}

/** A bowl, open above: its radius grows as the root of its height, as the air parts round a blunt nose. */
function bowl(): BufferGeometry {
  const places: number[] = [];
  const turns: number[] = [];
  const index: number[] = [];
  for (let j = 0; j <= ALONG; j++) {
    const up = (j / ALONG) ** 2;
    const wide = Math.sqrt(up) * 1.15 + up * 0.35;
    for (let i = 0; i <= ROUND; i++) {
      const angle = (i / ROUND) * Math.PI * 2;
      places.push(Math.cos(angle) * wide, up, Math.sin(angle) * wide);
      turns.push(angle, up);
      if (i === ROUND || j === ALONG) continue;
      const a = j * (ROUND + 1) + i;
      index.push(a, a + 1, a + ROUND + 1, a + 1, a + ROUND + 2, a + ROUND + 1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(places), 3));
  geometry.setAttribute('turned', new BufferAttribute(new Float32Array(turns), 2));
  geometry.setIndex(index);
  return geometry;
}

const VERTEX = `
attribute vec2 turned;
varying vec2 vAt;
varying float vEdge;
void main() {
  vAt = turned;
  vec4 at = modelViewMatrix * vec4(position, 1.);
  // How far it is turned from the lens: a thin sheet shows only where one looks along it.
  vec3 out_ = normalize(vec3(position.x, -.5 * (1. - turned.y), position.z) + 1e-4);
  vEdge = 1. - abs(dot(normalize(normalMatrix * out_), normalize(at.xyz)));
  gl_Position = projectionMatrix * at;
}`;

const FRAGMENT = `
uniform vec3 uColour;
uniform float uShare, uTime;
varying vec2 vAt;
varying float vEdge;
${NOISE}
void main() {
  vec2 round = vec2(cos(vAt.x), sin(vAt.x));
  // Long tongues, drawn up along it: broad slow ones, and finer ones between.
  float up = vAt.y;
  float n = noise(vec3(round * 2.4, up * 1.5 - uTime * 2.6));
  float m = noise(vec3(round * 6.5, up * 2.4 - uTime * 4.4 + 5.));
  float tongue = smoothstep(.28, .9, n * .62 + m * .5);
  float body = pow(max(0., vEdge), 1.7) * .9 + .1;
  // Brightest at its foot, and torn into nothing above.
  float rise = smoothstep(0., .1, up) * .5 + .5;
  float ends = pow(1. - smoothstep(.12, 1., up + (m - .5) * .3), 1.6);
  float light = body * ends * rise * (.3 + tongue);
  vec3 hot = mix(uColour, vec3(1., .74, .42), clamp(light * light * 1.4, 0., .8));
  gl_FragColor = vec4(hot * light * .85 * uShare, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
