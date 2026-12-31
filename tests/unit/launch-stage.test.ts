import { PerspectiveCamera } from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { Studio } from '../../src/bay/studio';
import { defaultTuning } from '../../src/config/tuning';
import { loadBuiltInContent } from '../../src/data/content';
import type { Plan } from '../../src/launch/draw';
import { LaunchStage } from '../../src/launch/launchStage';
import { cuesOf } from '../../src/launch/timeline';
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

describe('the end of a launch', () => {
  /** What is drawn as it goes. */
  const cleared = (dark: boolean) => {
    const draw = vi.fn<Studio['draw']>();
    const camera = new PerspectiveCamera();
    const studio = { camera, draw, dim: vi.fn(), stand: vi.fn() } as unknown as Studio;
    const wear = wearOf(content.builds.get('start')!.slots, content);
    new LaunchStage(wear, plan, cuesOf(4000, tuning.launch)).clear(studio, tuning, dark);
    return draw.mock;
  };

  it('leaves the canvas black where it was cut short, so that no picture flashes up between it and the run', () => {
    expect(cleared(true).lastCall?.[2]).toMatchObject({ exposure: 0 });
  });

  it('leaves its last picture where it was seen to its end, for the landing to cut in on', () => {
    expect(cleared(false).calls).toEqual([]);
  });
});
