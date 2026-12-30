import { expect, test } from 'playwright/test';
import sectors from '../../src/data/sectors.json' with { type: 'json' };
import { freeze, open, unfreeze, waitSteps } from './game';
import { goTo, runState } from './run';
import { middleColour } from './veil';

/** Each sector is lit like a place of its own (plan, Phase 5: light), seen in the picture's pixels. */

test('the sectors are lit differently: bright and cool, warm and low, nearly dark', async ({
  page,
}) => {
  test.slow();
  const errors = await open(page, 'seed=7&debug=1');
  const seen: { luminance: number; warmth: number }[] = [];
  for (let sector = 0; sector < sectors.length; sector++) {
    // The first room of a sector, which has no fight, so nothing flies or flashes.
    await goTo(page, sector, 'start');
    await expect.poll(async () => (await runState(page)).moving).toBe(false);
    await waitSteps(page, 90);
    await freeze(page);
    const [r, g, b] = await middleColour(page);
    await unfreeze(page);
    seen.push({ luminance: 0.2126 * r! + 0.7152 * g! + 0.0722 * b!, warmth: r! / Math.max(1, b!) });
  }
  // Whichever has more floor light and key light is brighter, in the data's own order.
  const order = sectors
    .map((_, i) => i)
    .sort((a, b) => sectors[b]!.light.floor - sectors[a]!.light.floor);
  for (let i = 1; i < order.length; i++) {
    expect(
      seen[order[i - 1]!]!.luminance,
      `sector ${order[i - 1]! + 1} against ${order[i]! + 1}`,
    ).toBeGreaterThan(seen[order[i]!]!.luminance * 1.1);
  }
  // The warm sector's key light has more red against blue than the cool one's, and so has its picture.
  const hue = (hex: string): number =>
    parseInt(hex.slice(1, 3), 16) / Math.max(1, parseInt(hex.slice(5, 7), 16));
  const [cool, warm] = [sectors[0]!, sectors[1]!];
  expect(hue(warm.light.keyColor)).toBeGreaterThan(hue(cool.light.keyColor));
  expect(seen[1]!.warmth).toBeGreaterThan(seen[0]!.warmth * 1.1);
  expect(errors).toEqual([]);
});
