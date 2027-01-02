import {
  Color,
  CustomBlending,
  DoubleSide,
  DstColorFactor,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PlaneGeometry,
  ShaderMaterial,
  type ColorRepresentation,
  type Vector3,
} from 'three';

/**
 * Flat marks, drawn hundreds at a time in one call: rings and soft shadows
 * on the floor, and the sparks, flashes and glows of a fight. A mark is a
 * square with a round shape drawn in it, laid along any two directions.
 *
 * Marks are drawn afresh each frame: `clear`, `add` each one, then `upload`.
 */
export class Marks {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly middle: InstancedBufferAttribute;
  private readonly across: InstancedBufferAttribute;
  private readonly along: InstancedBufferAttribute;
  private readonly colour: InstancedBufferAttribute;
  /**
   * The hole's radius as a share of the mark's, or -1 for a band and -2 for a
   * flame, its softness, how much it adds light rather than covering, and the
   * cosine of half the angle it fills, or -2 for all of it: a band has less than
   * that by how much of its ends fades.
   */
  private readonly shape: InstancedBufferAttribute;
  private readonly most: number;
  private count = 0;

  /**
   * `most` is how many it can show at once. Any past that are left out.
   * With `onto`, marks are light thrown on what is under them: a colour of 1
   * makes it twice as bright, so its own pattern shows in the light.
   */
  constructor(most: number, onto = false) {
    this.most = most;
    const each = (size: number): InstancedBufferAttribute =>
      new InstancedBufferAttribute(new Float32Array(most * size), size).setUsage(DynamicDrawUsage);
    this.middle = each(3);
    this.across = each(3);
    this.along = each(3);
    this.colour = each(4);
    this.shape = each(4);
    const plane = new PlaneGeometry(2, 2);
    const geometry = new InstancedBufferGeometry();
    geometry.setIndex(plane.getIndex());
    geometry.setAttribute('position', plane.getAttribute('position'));
    geometry.setAttribute('middle', this.middle);
    geometry.setAttribute('across', this.across);
    geometry.setAttribute('along', this.along);
    geometry.setAttribute('colour', this.colour);
    geometry.setAttribute('shape', this.shape);
    geometry.instanceCount = 0;
    const material = new ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
      // A mark may be laid along any two directions, so it may face away.
      side: DoubleSide,
      // Colours arrive already multiplied by their strength, so that one
      // batch can hold marks that cover and marks that add light.
      blending: CustomBlending,
      blendSrc: onto ? DstColorFactor : OneFactor,
      blendDst: onto ? OneFactor : OneMinusSrcAlphaFactor,
      defines: onto ? { ONTO: 1 } : {},
    });
    this.mesh = new Mesh(geometry, material);
    this.mesh.frustumCulled = false;
  }

  /** How many marks it holds now. */
  get size(): number {
    return this.count;
  }

  clear(): void {
    this.count = 0;
  }

  /** How much of each mark's own strength it is added with. */
  strength = 1;

  /**
   * Adds one mark, its `across` and `along` reaching from its middle to its
   * edges. `share` scales its look's alpha, so that one look can fade. A
   * round mark fills only `half` radians either side of `along`.
   */
  add(
    at: Vector3,
    across: Vector3,
    along: Vector3,
    look: MarkLook,
    share = 1,
    half = Math.PI,
  ): void {
    const i = this.count;
    const alpha = look.alpha * share * this.strength;
    if (i >= this.most || alpha <= 0) return;
    this.count += 1;
    this.middle.setXYZ(i, at.x, at.y, at.z);
    this.across.setXYZ(i, across.x, across.y, across.z);
    this.along.setXYZ(i, along.x, along.y, along.z);
    const { r, g, b } = look.colour;
    this.colour.setXYZW(i, r, g, b, alpha);
    const hole = look.flame ? -2 : look.band ? -1 : (look.hole ?? 0);
    // Past any cosine, so that a whole one has no seam behind.
    const angle = half < Math.PI ? Math.cos(half) : -2 - (look.ends ?? 0);
    this.shape.setXYZW(i, hole, look.soft ?? 0.1, look.light ?? 0, angle);
  }

  /** Sends the marks added since `clear` to be drawn. */
  upload(): void {
    this.mesh.geometry.instanceCount = this.count;
    this.mesh.visible = this.count > 0;
    if (this.count === 0) return;
    for (const list of [this.middle, this.across, this.along, this.colour, this.shape]) {
      list.clearUpdateRanges();
      list.addUpdateRange(0, this.count * list.itemSize);
      list.needsUpdate = true;
    }
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

/** How one mark looks. */
export interface MarkLook {
  /** Above 1 it is bright enough to glow. */
  readonly colour: Color;
  readonly alpha: number;
  /** The radius of the hole in the middle, as a share of the mark's: 0, a disc, unless given. */
  readonly hole?: number;
  /** Fills the whole square instead of a round shape: `soft` then fades its two long sides. */
  readonly band?: boolean;
  /** How much of a band's length fades out at each end, as a share of half of it: 0 unless given. */
  readonly ends?: number;
  /** Fills it with a flame instead, from its root at the start of `along` to its tip: brightest at the root, and narrowing. */
  readonly flame?: boolean;
  /** How much of the shape is its fading edge, from 0 to 1: 0.1 unless given. */
  readonly soft?: number;
  /** 0 covers what is under it, 1 only adds light to it: 0 unless given. */
  readonly light?: number;
}

/** A mark's colour, `strength` times as bright. */
export const markColour = (colour: ColorRepresentation, strength = 1): Color =>
  new Color(colour).multiplyScalar(strength);

const VERTEX = `
attribute vec3 middle, across, along;
attribute vec4 colour, shape;
varying vec2 vAt;
varying vec4 vColour;
varying vec4 vShape;
void main() {
  vAt = position.xy;
  vColour = colour;
  vShape = shape;
  vec3 place = middle + across * position.x + along * position.y;
  gl_Position = projectionMatrix * viewMatrix * vec4(place, 1.);
}`;

const FRAGMENT = `
varying vec2 vAt;
varying vec4 vColour;
varying vec4 vShape;
void main() {
  float d = length(vAt);
  float edge = fwidth(d);
  float soft = max(vShape.y, edge * 1.5);
  float cover = 1. - smoothstep(1. - soft, 1., d);
  float heat = 1.;
  if (vShape.x < -1.5) {
    float down = vAt.y * .5 + .5;
    float wide = mix(.42, 1., smoothstep(0., .3, down)) * (1. - .55 * down);
    float over = abs(vAt.x) / max(wide, 1e-3);
    float body = exp(-3.2 * over * over) * step(over, 1.6);
    float left = 1. - down;
    cover = body * left * left * smoothstep(0., .05, down);
    heat = 1. + 2.2 * exp(-down * 7.) * body;
  } else if (vShape.x < 0.) {
    vec2 q = abs(vAt);
    vec2 thin = fwidth(vAt) * 1.5;
    cover = (1. - smoothstep(1. - max(vShape.y, thin.x), 1., q.x)) * (1. - smoothstep(1. - max(-2. - vShape.w, thin.y), 1., q.y));
  } else if (vShape.x > 0.) {
    // A ring fades from its middle line to both edges, by the same amount.
    float inner = max(soft * (1. - vShape.x), edge * 1.5);
    cover = (1. - smoothstep(1. - inner, 1., d)) * smoothstep(vShape.x, vShape.x + inner, d);
  } else {
    cover *= cover;
  }
  if (vShape.w > -1.5) {
    float turn = vAt.y / max(d, 1e-4);
    float side = fwidth(turn) * 1.5;
    cover *= smoothstep(vShape.w - side, vShape.w + side, turn);
  }
  float a = cover * vColour.a;
  if (a < .002) discard;
  gl_FragColor = vec4(vColour.rgb * heat * a, a * (1. - vShape.z));
  // Light multiplies a colour that has been through these already.
  #ifndef ONTO
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #endif
}`;
