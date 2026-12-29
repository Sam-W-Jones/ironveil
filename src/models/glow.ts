import {
  HalfFloatType,
  Vector2,
  WebGLRenderTarget,
  type Camera,
  type Scene,
  type WebGLRenderer,
} from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

/**
 * Picks out what glows: light much redder than it is blue. The usual pass
 * picks anything bright, which would put a haze on every white highlight.
 */
const HOT_ORANGE = `
uniform sampler2D tDiffuse;
varying vec2 vUv;
void main() {
  vec4 t = texture2D(tDiffuse, vUv);
  float hot = t.r - t.b * 1.2;
  gl_FragColor = vec4(t.rgb * smoothstep(1.2, 2.3, hot), 1.);
}`;

/** A little noise on the last pass, so that the dark gradients do not break into bands. */
const DITHER = `
  gl_FragColor.rgb += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 170.;
}`;

/** The studio's finish: the scene drawn, its hot orange blooming, then tone mapped with a little grain. */
export class StudioComposer {
  readonly composer: EffectComposer;
  readonly bloom: UnrealBloomPass;

  constructor(renderer: WebGLRenderer, scene: Scene, camera: Camera, samples = 4) {
    const target = new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples });
    this.composer = new EffectComposer(renderer, target);
    this.bloom = new UnrealBloomPass(new Vector2(4, 4), 0.34, 0.45, 0);
    this.bloom.materialHighPassFilter.fragmentShader = HOT_ORANGE;
    const output = new OutputPass();
    output.material.fragmentShader = output.material.fragmentShader.replace(/}\s*$/, DITHER);
    this.composer.addPass(new RenderPass(scene, camera));
    this.composer.addPass(this.bloom);
    this.composer.addPass(output);
  }

  /** Follows the canvas: its size in CSS pixels, and the renderer's pixel ratio. */
  setSize(width: number, height: number, pixelRatio: number): void {
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(width, height);
  }

  render(deltaSeconds: number): void {
    this.composer.render(deltaSeconds);
  }

  dispose(): void {
    for (const pass of this.composer.passes) pass.dispose();
    this.composer.dispose();
  }
}
