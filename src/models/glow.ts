import {
  HalfFloatType,
  Vector2,
  Vector4,
  WebGLRenderTarget,
  type Camera,
  type Scene,
  type WebGLRenderer,
} from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { LingerPass } from './linger';

/**
 * Picks out what glows: light much redder than it is blue. The usual pass
 * picks anything bright, which would put a haze on every white highlight.
 * A picture may ask for its cold light to glow too, which takes more of it.
 * A pixel that is no number, or far past any light there is, would spread over
 * the whole picture from here: it glows no more than the rest.
 */
const HOT_ORANGE = `
uniform sampler2D tDiffuse;
uniform float uCold;
varying vec2 vUv;
void main() {
  vec4 t = texture2D(tDiffuse, vUv);
  // A single broken pixel would be spread over the whole picture, and turn it white.
  float all = t.r + t.g + t.b;
  t.rgb = min(t.r, min(t.g, t.b)) >= 0. && all < 1e5 ? min(t.rgb, 256.) : vec3(0.);
  float hot = t.r - t.b * 1.2;
  float cold = t.b - t.r * .5;
  gl_FragColor = vec4(t.rgb * max(smoothstep(1.2, 2.3, hot), uCold * smoothstep(.9, 2.2, cold)), 1.);
}`;

/** How far a quick camera drags the picture: along it, up it and outward, by shares of its size, and how sharp its middle stays. */
export type Smear = readonly [x: number, y: number, outward: number, held: number];

/** The picture before it is tone mapped, dragged along by a camera that turned quickly or rushed ahead. */
const SMEAR = `
  // What the camera follows stands in the middle, and stays sharp.
  float sharp = uSmear.w * (1. - smoothstep(.16, .5, length((vUv - .5) * vec2(1.6, 1.))));
  vec2 drag = uSmear.xy * (1. - sharp) + (vUv - .5) * uSmear.z;
  if (dot(drag, drag) < 1e-6) {
    gl_FragColor = texture2D( tDiffuse, vUv );
  } else {
    float jitter = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
    vec4 sum = vec4(0.);
    for (int i = 0; i < 20; i++) sum += texture2D(tDiffuse, vUv + drag * ((float(i) + jitter) / 20. - .5));
    gl_FragColor = sum / 20.;
  }`;
/** The line of the pass that reads the picture, which the smear takes the place of. */
const READS = 'gl_FragColor = texture2D( tDiffuse, vUv );';

/**
 * The last of the last pass: colour and light drained from the picture's
 * edge, then a little noise, so that the dark gradients do not break into bands.
 */
const FINISH = `
  float rim = smoothstep(.42, .98, length((vUv - .5) * vec2(1.5, 1.35)) * 1.12);
  float grey = dot(gl_FragColor.rgb, vec3(.2126, .7152, .0722));
  gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(grey), rim * uEdge.x) * (1. - rim * uEdge.y);
  gl_FragColor.rgb += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 170.;
}`;

/** The studio's finish: the scene drawn, its hot orange blooming, then tone mapped with a little grain. */
export class StudioComposer {
  readonly composer: EffectComposer;
  readonly bloom: UnrealBloomPass;
  private readonly view: RenderPass;
  private readonly rim = new Vector2();
  private readonly drag = new Vector4();
  /** Made when it is first asked for: it holds two pictures of its own. */
  private lingers: LingerPass | null = null;

  constructor(renderer: WebGLRenderer, scene: Scene, camera: Camera, samples = 4) {
    const target = new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples });
    this.composer = new EffectComposer(renderer, target);
    this.bloom = new UnrealBloomPass(new Vector2(4, 4), 0.34, 0.45, 0);
    this.bloom.materialHighPassFilter.fragmentShader = HOT_ORANGE;
    this.bloom.materialHighPassFilter.uniforms.uCold = { value: 0 };
    const output = new OutputPass();
    output.material.uniforms.uEdge = { value: this.rim };
    output.material.uniforms.uSmear = { value: this.drag };
    output.material.fragmentShader = output.material.fragmentShader
      .replace('void main', 'uniform vec2 uEdge;\nuniform vec4 uSmear;\nvoid main')
      .replace(READS, SMEAR)
      .replace(/}\s*$/, FINISH);
    this.view = new RenderPass(scene, camera);
    this.composer.addPass(this.view);
    this.composer.addPass(this.bloom);
    this.composer.addPass(output);
  }

  /** Sees the scene through another camera from now on. */
  through(camera: Camera): void {
    this.view.camera = camera;
  }

  /** How much colour and light the picture loses toward its edge, from 0 to 1. */
  edge(drain: number, dark: number): void {
    this.rim.set(drain, dark);
  }

  /** How strongly cold light glows, from 0 to 1. */
  chill(share: number): void {
    this.bloom.materialHighPassFilter.uniforms.uCold.value = share;
  }

  /** Smears the picture along `x` and `y`, and outward from its middle, by shares of its size: 0 for none. `held` keeps the middle sharp. */
  smear([x, y, outward, held]: Smear): void {
    this.drag.set(x, y, outward, held);
  }

  /** Leaves so much of the last picture in the next, from 0 to 1, or null for none, and nothing to hold on to. */
  linger(share: number | null): void {
    if (!this.lingers && share !== null) this.composer.addPass((this.lingers = new LingerPass()));
    this.lingers?.keep(share);
  }

  /** Follows the canvas: its size in CSS pixels, and the renderer's pixel ratio. */
  setSize(width: number, height: number, pixelRatio: number): void {
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(width, height);
    // What it held had the old size, and is gone.
    this.lingers?.keep(null);
  }

  render(deltaSeconds: number): void {
    this.composer.render(deltaSeconds);
  }

  dispose(): void {
    for (const pass of this.composer.passes) pass.dispose();
    this.composer.dispose();
  }
}
