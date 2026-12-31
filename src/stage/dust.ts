import {
  Color,
  CustomBlending,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PlaneGeometry,
  ShaderMaterial,
  Vector3,
} from 'three';
import { ModelRandom } from '../models/random';

/** The most puffs there can be at once. */
const MOST = 320;

/** How a burst of dust goes. Lengths are in stage pixels, times in seconds. */
export interface DustBurst {
  readonly count: number;
  /** How far out it starts, how far it rolls, and how high it is thrown. */
  readonly from: number;
  readonly reach: number;
  readonly lift: number;
  /** How large a puff grows, and how long it hangs. */
  readonly size: number;
  readonly life: number;
  /** How thick it is at first, from 0 to 1. */
  readonly thick: number;
  /** The way it drifts, on top of rolling outward. */
  readonly drift?: Vector3;
}

/** A block that stands in the way of dust, on the stage's floor. */
export interface Solid {
  readonly left: number;
  readonly right: number;
  readonly back: number;
  readonly front: number;
}

/** How much of the way it cannot go forward dust goes up instead, against a wall. */
const CLIMBS = 0.75;

interface Puff {
  readonly at: Vector3;
  readonly way: Vector3;
  /** The share of its way at which it meets something, and climbs that instead: 1 if it never does. */
  meets: number;
  age: number;
  life: number;
  size: number;
  thick: number;
  seed: number;
  /** How far off it is as the camera looks, for drawing the farthest first. */
  far: number;
}

const at = new Vector3();

/**
 * Dust for the scripted scenes: soft, uneven puffs that roll out along the
 * floor and hang. Seen from low and near, a flat grey disc would be plain to
 * see, so these are shaped by noise, lit from above, and thin out into the
 * floor. They are drawn in one call, and in the fight there are none.
 */
export class Dust {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly puffs: Puff[] = [];
  private count = 0;
  private readonly random = new ModelRandom(7331);
  private readonly places: InstancedBufferAttribute;
  private readonly looks: InstancedBufferAttribute;
  /** What stands in the room it is thrown in. */
  solid: readonly Solid[] = [];
  /** How many times as fast it goes: more once the fight is on. */
  private haste = 1;

  constructor() {
    const each = (size: number): InstancedBufferAttribute =>
      new InstancedBufferAttribute(new Float32Array(MOST * size), size).setUsage(DynamicDrawUsage);
    this.places = each(4);
    this.looks = each(3);
    const plane = new PlaneGeometry(2, 2);
    const geometry = new InstancedBufferGeometry();
    geometry.setIndex(plane.getIndex());
    geometry.setAttribute('position', plane.getAttribute('position'));
    geometry.setAttribute('place', this.places);
    geometry.setAttribute('look', this.looks);
    geometry.instanceCount = 0;
    this.mesh = new Mesh(
      geometry,
      new ShaderMaterial({
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        uniforms: {
          uColour: { value: new Color(1, 1, 1) },
          uShade: { value: new Color(0, 0, 0) },
          uFire: { value: new Vector3() },
          uFireColour: { value: new Color(0, 0, 0) },
          uFireReach: { value: 1 },
        },
        transparent: true,
        depthWrite: false,
        blending: CustomBlending,
        blendSrc: OneFactor,
        blendDst: OneMinusSrcAlphaFactor,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    // Over the marks on the floor and under the sparks, which shine through it.
    this.mesh.renderOrder = 9;
  }

  /** How many puffs hang in the air. */
  get size(): number {
    return this.count;
  }

  /** Throws a ring of dust from `from` outward along the floor, or, with no reach, a cloud that only swells. */
  throw(from: Vector3, burst: DustBurst): void {
    const { random } = this;
    const start = random.next() * Math.PI * 2;
    for (let i = 0; i < burst.count && this.count < MOST; i++) {
      const turn = start + ((i + random.next() * 0.9) / burst.count) * Math.PI * 2;
      const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
      const puff = this.next();
      puff.at.copy(from);
      puff.at.x += cos * burst.from;
      puff.at.z += sin * burst.from;
      const far = burst.reach * (0.35 + 0.65 * random.next());
      puff.way.set(cos * far, burst.lift * (0.2 + 0.8 * random.next()), sin * far);
      if (burst.drift) puff.way.addScaledVector(burst.drift, 0.5 + 0.5 * random.next());
      puff.meets = meetsAt(puff.at, puff.way, this.solid);
      puff.life = burst.life * (0.55 + 0.45 * random.next());
      puff.size = burst.size * (0.6 + 0.4 * random.next());
      puff.thick = burst.thick * (0.7 + 0.3 * random.next());
      puff.seed = random.next() * 60;
      puff.age = 0;
    }
  }

  /** Clears it away sooner: the fight goes on, and dust must hide nothing in it. */
  hurry(times: number): void {
    this.haste = Math.max(this.haste, times);
  }

  step(dt: number): void {
    for (let i = this.count - 1; i >= 0; i--) {
      const puff = this.puffs[i];
      if (!puff) continue;
      puff.age += dt * this.haste;
      if (puff.age < puff.life) continue;
      this.count -= 1;
      const last = this.puffs[this.count];
      if (last) [this.puffs[i], this.puffs[this.count]] = [last, puff];
    }
    if (this.count === 0) this.haste = 1;
  }

  /** The light it hangs in: from above, in the shade, and from a fire at a point of the stage. */
  light(colour: Color, shade: Color, fire: Vector3, fireColour: Color, reach: number): void {
    const { uniforms } = this.mesh.material;
    uniforms.uColour?.value.copy(colour);
    uniforms.uShade?.value.copy(shade);
    uniforms.uFire?.value.copy(fire);
    uniforms.uFireColour?.value.copy(fireColour);
    if (uniforms.uFireReach) uniforms.uFireReach.value = Math.max(1, reach);
  }

  /** Lays the puffs out for a camera that looks along `ahead`. */
  draw(ahead: Vector3): void {
    const { puffs, places, looks, mesh, count } = this;
    mesh.visible = count > 0;
    mesh.geometry.instanceCount = count;
    if (count === 0) return;
    const alive = puffs.slice(0, count);
    for (const puff of alive) puff.far = placeOf(puff, at).dot(ahead);
    alive.sort((a, b) => b.far - a.far);
    alive.forEach((puff, i) => {
      const share = puff.age / puff.life;
      const { x, y, z } = placeOf(puff, at);
      // It bursts out, then swells ever more slowly.
      const size = puff.size * (0.25 + 0.75 * (1 - Math.exp(-3 * share)));
      const come = Math.min(1, puff.age / 0.05);
      places.setXYZW(i, x, y + size * 0.35, z, size);
      looks.setXYZ(i, puff.thick * come * (1 - share) ** 1.4, puff.seed, share);
    });
    for (const list of [places, looks]) {
      list.clearUpdateRanges();
      list.addUpdateRange(0, count * list.itemSize);
      list.needsUpdate = true;
    }
  }

  private next(): Puff {
    const puff = (this.puffs[this.count] ??= {
      at: new Vector3(),
      way: new Vector3(),
      ...{ meets: 1, age: 0, life: 1, size: 1, thick: 1, seed: 0, far: 0 },
    });
    this.count += 1;
    return puff;
  }

  clear(): void {
    this.count = 0;
    this.haste = 1;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

/** Where a puff is: thrown out fast, and stopped by the air. One that meets a wall goes up it instead. */
function placeOf({ at: from, way, meets, age }: Puff, out: Vector3): Vector3 {
  const share = 1 - Math.exp(-3.2 * age);
  out.copy(from).addScaledVector(way, share);
  const over = share - meets;
  if (over <= 0) return out;
  out.x -= way.x * over;
  out.z -= way.z * over;
  out.y += Math.hypot(way.x, way.z) * over * CLIMBS;
  return out;
}

/** The share of its way at which something thrown from a point meets a block, or 1. From inside one, it goes free. */
function meetsAt(from: Vector3, way: Vector3, solid: readonly Solid[]): number {
  let first = 1;
  for (const { left, right, back, front } of solid) {
    const [ax, bx] = crossing(from.x, way.x, left, right);
    const [az, bz] = crossing(from.z, way.z, back, front);
    const [comes, goes] = [Math.max(ax, az), Math.min(bx, bz)];
    if (comes > 0 && comes < goes) first = Math.min(first, comes);
  }
  return first;
}

/** When something at `at`, going `way`, is between two lines: from when, and until when. */
function crossing(at: number, way: number, low: number, high: number): [number, number] {
  if (Math.abs(way) < 1e-6) return at > low && at < high ? [-Infinity, Infinity] : [1, 0];
  const [a, b] = [(low - at) / way, (high - at) / way];
  return a < b ? [a, b] : [b, a];
}

const VERTEX = `
attribute vec4 place;
attribute vec3 look;
varying vec2 vAt;
varying vec3 vLook;
varying vec3 vWorld;
varying float vSize;
void main() {
  vAt = position.xy;
  vLook = look;
  vSize = place.w;
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vWorld = place.xyz + (right * position.x + up * position.y) * place.w;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.);
}`;

const FRAGMENT = `
uniform vec3 uColour, uShade, uFire, uFireColour;
uniform float uFireReach;
varying vec2 vAt;
varying vec3 vLook;
varying vec3 vWorld;
varying float vSize;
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
void main() {
  float d = length(vAt);
  if (d > 1.) discard;
  // The clumps drift apart as it ages.
  vec2 q = vAt * (1.7 - .5 * vLook.z) + vLook.y;
  float clumps = noise(q) * .6 + noise(q * 2.3 + 9.) * .28 + noise(q * 5.1) * .12;
  float body = 1. - smoothstep(.1, 1., d + (clumps - .5) * 1.1);
  // It lies on the floor, and must not end in a line there.
  float low = smoothstep(0., vSize * .55, vWorld.y);
  float a = vLook.x * body * body * low;
  if (a < .003) discard;
  float top = clamp(.5 + vAt.y * .45 + (clumps - .5) * 1.3, 0., 1.);
  vec3 colour = mix(uShade, uColour, top);
  float near = max(0., 1. - distance(vWorld, uFire) / uFireReach);
  colour += uFireColour * near * near * (.5 + clumps);
  gl_FragColor = vec4(colour * a, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
