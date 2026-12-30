import {
  Color,
  HalfFloatType,
  Mesh,
  MeshBasicMaterial,
  NoToneMapping,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector4,
  WebGLRenderTarget,
  type WebGLRenderer,
} from 'three';
import type { Tuning } from '../config/tuning';
import type { PlaceId } from '../data/modelIds';
import type { Rect } from '../data/schemas';
import { NOISE_GLSL } from '../models/noise';
import type { Arena } from '../sim/arena';
import { depthOf, type Space } from './space';

/** The most blocks that can darken the floor round them: GLSL needs a fixed size. */
const MOST_BLOCKS = 48;

const VERTEX = `
uniform vec2 uSize;
varying vec2 vP;
void main() {
  vP = vec2(uv.x, 1. - uv.y) * uSize;
  gl_Position = vec4(position.xy, 0., 1.);
}`;

/**
 * Plates of two sizes in staggered rows, each a little lighter or darker
 * than the next, with worn seams, bolts and scuffs, under one pool of light.
 * It is worked out in room pixels, so it lines up with what stands on it.
 */
const FRAGMENT = `
varying vec2 vP;
uniform vec2 uSize;
uniform vec3 uBase, uLit, uSeam;
uniform float uRadius, uPlate, uSeams, uGrain;
uniform vec4 uBlocks[${MOST_BLOCKS}];
uniform int uCount;
${NOISE_GLSL}
// The tone mapping crushes dark colours toward black and blue. This undoes it
// ahead of time, so the floor shows in the very colours it was given.
vec3 untoned(vec3 c) {
  float least = min(c.r, min(c.g, c.b));
  return c + (least < .04 ? .4 * sqrt(max(least, 0.)) : least + .04) - least;
}
float h2(vec2 p) { return h3(vec3(p, 3.7)); }
float outside(vec2 p, vec4 r) {
  vec2 d = max(abs(p - r.xy) - r.zw, 0.);
  return length(d);
}
void main() {
  vec2 p = vP;
  float row = floor(p.y / uPlate);
  float shift = h2(vec2(row, 1.)) * uPlate;
  float across = p.x + shift;
  float width = uPlate * (h2(vec2(row, 2.)) > .5 ? 1.5 : 1.);
  vec2 cell = vec2(floor(across / width), row);
  vec2 inside = vec2(mod(across, width), mod(p.y, uPlate));
  vec2 size = vec2(width, uPlate);
  vec2 edge = min(inside, size - inside);
  float seam = min(edge.x, edge.y);
  // Some plates are cut in two again.
  if (h2(cell + 9.) > .55) seam = min(seam, abs(inside.x - size.x * .5));
  float line = 1. - smoothstep(.6, 1.7, seam);
  float lip = smoothstep(1.4, 2.2, seam) * (1. - smoothstep(2.2, 3.6, seam));
  float tone = .84 + .32 * h2(cell);
  float stain = ns(vec3(p * .011, 1.)) * .6 + ns(vec3(p * .05, 4.)) * .4;
  float scuff = ns(vec3(p.x * .02, p.y * .4, 2.)) * ns(vec3(p * .7, 5.));
  float wear = mix(1., .55 + .75 * stain + .5 * scuff * scuff, uGrain);
  // Bolts sit in the plates' corners.
  float bolt = 1. - smoothstep(1., 2., length(edge - 7.));
  float reach = length((p - uSize * .5) / vec2(1.25, 1.)) / uRadius;
  float light = exp(-reach * reach * 1.6);
  vec3 colour = mix(uBase, uLit, light) * tone * wear;
  colour *= 1. + uSeams * (.35 * lip + .3 * bolt);
  colour = mix(colour, uSeam, line * uSeams);
  // The corners where blocks meet the floor are darker.
  float shade = 1.;
  for (int i = 0; i < uCount; i++) {
    float d = outside(p, uBlocks[i]);
    shade *= mix(.42, 1., smoothstep(0., 30., d));
  }
  gl_FragColor = vec4(untoned(colour * shade), 1.);
}`;

/** How each kind of place's floor is painted. */
const FLOOR_KINDS: Readonly<Record<PlaceId, string>> = {
  yards: FRAGMENT,
  halls: FRAGMENT,
  deep: FRAGMENT,
};

const vectorOf = (r: Rect): Vector4 => new Vector4(r.x + r.w / 2, r.y + r.h / 2, r.w / 2, r.h / 2);

/**
 * The room's floor. Its pattern is worked out once, when the room is built,
 * and kept as a picture: drawing it then costs next to nothing a frame.
 */
export class Floor {
  readonly mesh: Mesh<PlaneGeometry, MeshBasicMaterial>;
  private readonly target: WebGLRenderTarget;

  /** `scale` is the picture's pixels for each pixel of the room. */
  constructor(
    renderer: WebGLRenderer,
    arena: Arena,
    /** What sort of floor it is. */
    place: PlaceId,
    space: Space,
    look: Tuning['floor'],
    scale: number,
  ) {
    const { width, height } = arena;
    // Dark colours would show steps in 8 bits, so the picture is kept in 16.
    this.target = new WebGLRenderTarget(Math.round(width * scale), Math.round(height * scale), {
      type: HalfFloatType,
      depthBuffer: false,
    });
    this.paint(renderer, arena, place, look);
    const geometry = new PlaneGeometry(width, depthOf(space, height)).rotateX(-Math.PI / 2);
    this.mesh = new Mesh(geometry, new MeshBasicMaterial({ map: this.target.texture }));
    this.mesh.position.set(width / 2, 0, depthOf(space, height) / 2);
  }

  private paint(
    renderer: WebGLRenderer,
    arena: Arena,
    place: PlaceId,
    look: Tuning['floor'],
  ): void {
    const blocks = [...arena.walls, ...arena.cover].slice(0, MOST_BLOCKS).map(vectorOf);
    const count = blocks.length;
    while (blocks.length < MOST_BLOCKS) blocks.push(new Vector4());
    const material = new ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FLOOR_KINDS[place],
      uniforms: {
        uSize: { value: new Vector2(arena.width, arena.height) },
        uBase: { value: new Color(look.baseColor) },
        uLit: { value: new Color(look.litColor) },
        uSeam: { value: new Color(look.seamColor) },
        uRadius: { value: look.lightRadius },
        uPlate: { value: look.plateSize },
        uSeams: { value: look.seamStrength },
        uGrain: { value: look.grain },
        uBlocks: { value: blocks },
        uCount: { value: count },
      },
      depthTest: false,
      depthWrite: false,
    });
    const plane = new PlaneGeometry(2, 2);
    const scene = new Scene();
    const quad = new Mesh(plane, material);
    quad.frustumCulled = false;
    scene.add(quad);
    const before = renderer.getRenderTarget();
    const tone = renderer.toneMapping;
    renderer.toneMapping = NoToneMapping;
    renderer.setRenderTarget(this.target);
    renderer.render(scene, new OrthographicCamera());
    renderer.setRenderTarget(before);
    renderer.toneMapping = tone;
    material.dispose();
    plane.dispose();
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.target.dispose();
  }
}
