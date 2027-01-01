import { MeshStandardMaterial, PerspectiveCamera, Texture } from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { Studio } from '../../src/bay/studio';
import { defaultTuning } from '../../src/config/tuning';
import { loadBuiltInContent } from '../../src/data/content';
import type { Plan } from '../../src/launch/draw';
import { LaunchStage } from '../../src/launch/launchStage';
import { cuesOf } from '../../src/launch/timeline';
import { createSkinUniforms, wearSkin } from '../../src/models/skinShader';
import { wearOf } from '../../src/stage/wear';

const tuning = defaultTuning();
const content = loadBuiltInContent();
const lines = [{ who: 'control', text: 'Go.' }] as const;
const plan: Plan = {
  set: { id: 'test', when: 'any', lines: [...lines] },
  lines: [...lines],
  quirk: null,
  look: { side: 1, number: 7, ring: 4 },
};

// The number on the chest is painted on a canvas, and there is none here.
vi.mock('../../src/models/lettering', () => ({ letteringTexture: () => new Texture() }));

/** What makes every skin's plates dull, as the shader is given it. */
function matte(): { readonly value: number } {
  const material = new MeshStandardMaterial();
  wearSkin(material, createSkinUniforms());
  const shader = { uniforms: {}, vertexShader: '', fragmentShader: '' };
  material.onBeforeCompile(shader as never, undefined as never);
  return (shader.uniforms as { uMatte: { value: number } }).uMatte;
}

const stage = (draw: Studio['draw']) => {
  const camera = new PerspectiveCamera(50, 16 / 9);
  const studio = { camera, draw, dim: vi.fn(), stand: vi.fn() } as unknown as Studio;
  const wear = wearOf(content.builds.get('start')!.slots, content);
  const cues = cuesOf(4000, tuning.launch);
  return { studio, cues, launch: new LaunchStage(wear, plan, cues) };
};

describe('the armour in a launch', () => {
  it('is dull while it turns, and as polished as ever for whatever is drawn next', () => {
    // Every skin shares it: a codex or a bay opened after a launch would be dull too.
    const uMatte = matte();
    const seen: number[] = [];
    const { studio, cues, launch } = stage(() => seen.push(uMatte.value));
    launch.prepare(studio, tuning);
    seen.length = 0;
    for (const ms of [cues.shots.stand.to - 50, cues.cloud, cues.brake + 200]) {
      launch.draw(studio, 960, 540, tuning, { ms, dt: 1 / 60, still: false });
      expect(uMatte.value).toBe(0);
    }
    const [standing, ...falling] = seen;
    expect(standing).toBe(0);
    for (const dulled of falling) expect(dulled).toBeGreaterThan(0.7);
  });
});

describe('the end of a launch', () => {
  /** What is drawn as it goes. */
  const cleared = (dark: boolean) => {
    const draw = vi.fn<Studio['draw']>();
    const { studio, launch } = stage(draw);
    launch.clear(studio, tuning, dark);
    return draw.mock;
  };

  it('leaves the canvas black where it was cut short, so that no picture flashes up between it and the run', () => {
    expect(cleared(true).lastCall?.[2]).toMatchObject({ exposure: 0 });
  });

  it('leaves its last picture where it was seen to its end, for the landing to cut in on', () => {
    expect(cleared(false).calls).toEqual([]);
  });
});
