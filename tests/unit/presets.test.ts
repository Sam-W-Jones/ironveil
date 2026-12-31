import { describe, expect, it } from 'vitest';
import { tuning } from '../../src/config/tuning';
import { loadBuiltInContent } from '../../src/data/content';
import { mechStats } from '../../src/sim/build';
import { NO_INPUT } from '../../src/sim/player';
import { createWorld, resetRoom, step } from '../../src/sim/world';

const content = loadBuiltInContent();
const preset = (id: string) => ({ ...content.builds.get(id)!.slots });

describe('the build presets', () => {
  it('are the light and heavy builds the plan sets out', () => {
    expect(preset('light')).toEqual({
      core: 'fission-core',
      legs: 'hover-legs',
      leftArm: 'beam-cutter',
      rightArm: 'autocannon',
      head: null,
      back: 'pulse',
    });
    expect(preset('heavy')).toEqual({
      core: 'overclocked-core',
      legs: 'siege-legs',
      leftArm: 'charge-lance',
      rightArm: 'scattergun',
      head: 'scanner',
      back: 'pulse',
    });
  });

  it('each stay within their power, the light one with none to spare', () => {
    const light = mechStats(preset('light'), content, tuning).budget;
    expect([light.powerDraw, light.powerSupply]).toEqual([10, 10]);
    const heavy = mechStats(preset('heavy'), content, tuning).budget;
    expect([heavy.powerDraw, heavy.powerSupply]).toEqual([13, 16]);
  });

  it('are slowed a little by their weight if light, and not at all on the heavy one’s six legs', () => {
    const light = mechStats(preset('light'), content, tuning);
    // 11 on hover legs that carry 10: one over, 4% slower.
    expect([light.budget.weight, light.budget.carry]).toEqual([11, 10]);
    expect(light.speedShare).toBeCloseTo(0.96);
    const heavy = mechStats(preset('heavy'), content, tuning);
    // 18 on siege legs that carry 20.
    expect([heavy.budget.weight, heavy.budget.carry]).toEqual([18, 20]);
    expect(heavy.speedShare).toBe(1);
    expect(heavy.heat.floor).toBe(48);
  });

  it('come back when the room resets, as the starting build does', () => {
    const world = createWorld({ seed: 1, tuning, content, build: preset('heavy') });
    world.player.build.leftArm = null;
    step(world, NO_INPUT);
    resetRoom(world);
    expect(world.player.build).toEqual(preset('heavy'));
  });
});
