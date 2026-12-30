import { expect, test } from 'playwright/test';
import { createServer, type ViteDevServer } from 'vite';
import { luminance, type FloorMeasure } from '../../dev/floorMeasure';
import { PALETTE_IDS, PALETTES } from '../../src/config/palettes';
import sectors from '../../src/data/sectors.json' with { type: 'json' };
import { NEAR_SHARE } from '../../src/stage/glows';
import { rgb, tuning } from './game';

/**
 * Holds each place's floor quiet (plan, Phase 9): dev/floor.html paints it
 * alone, with no cover, and measures its own picture. The build leaves the
 * dev pages out, so they are served from the source.
 *
 * Contrast is in steps of CIE lightness, of which there are 100. Each limit
 * lies between the three floors as they were judged good and what it is there
 * to refuse, both measured this way.
 */
const LIMITS = {
  /**
   * They measure 0.60 to 1.43 in their busiest square. The floor before them,
   * which read as brickwork, measured 1.67 in the yards, and these measure
   * 1.71 and up when far too worn.
   */
  busiest: 1.6,
  /**
   * They measure 0.13 to 0.41 in their plainest square, so wherever you are,
   * something passes under you. With no wear, marks or seams it is 0.06 to 0.11.
   */
  plainest: 0.12,
  /**
   * As a share of the dimmest bullet in any palette, and under the lamp you
   * carry. A quarter of it leaves the game's own pair about 3 to 1 on the
   * brightest speck of the floor, as tests/unit/stage-light.test.ts asks.
   */
  brightest: 0.25,
  /** The brickwork matched itself fully, a few rows on. These match no better than 0.4. */
  repeats: 0.6,
};

const lightOf = (colour: string): number => {
  const [r, g, b] = rgb(colour);
  return luminance(r!, g!, b!);
};
const dimmest = Math.min(
  ...PALETTE_IDS.flatMap((id) => [PALETTES[id].enemy, PALETTES[id].player]).map(lightOf),
);

/** How much brighter your lamp makes the floor where both of its pools are at their brightest: see glows.ts. */
const underLamp = (share: number): number => {
  const lamp = lightOf(tuning.light.lampColor) * tuning.light.lampFloor * share;
  return (1 + lamp) * (1 + lamp * NEAR_SHARE);
};

let server: ViteDevServer;
test.beforeAll(async () => {
  server = await createServer({
    configFile: false,
    logLevel: 'error',
    // Nothing is bundled ahead, so nothing is written, and no page loads twice.
    optimizeDeps: { noDiscovery: true, include: [] },
    server: { host: '127.0.0.1', port: 4900, hmr: false, watch: null },
  });
  await server.listen();
});
test.afterAll(() => server.close());

for (const [sector, { place, name, light }] of sectors.entries()) {
  test(`the floor of ${place} is quiet, dark, not plain, and in no rows`, async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 1000 });
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const measure = async (settings: string): Promise<FloorMeasure> => {
      await page.goto(`${server.resolvedUrls!.local[0]}dev/floor.html?sector=${sector}${settings}`);
      await expect(page.locator('body')).toHaveAttribute('data-measure', /./);
      return JSON.parse((await page.locator('body').getAttribute('data-measure')) ?? '');
    };

    const floor = await measure('');
    expect(floor.busiest, `${name}, fine contrast`).toBeLessThan(LIMITS.busiest);
    expect(floor.plainest, `${name}, fine contrast`).toBeGreaterThan(LIMITS.plainest);
    const lit = floor.brightest * underLamp(light.lamp);
    expect(lit / dimmest, `${name}, against a bullet`).toBeLessThan(LIMITS.brightest);
    expect(floor.repeats, `${name}, rows`).toBeLessThan(LIMITS.repeats);

    // The limits do refuse the same floor worn far too much, and worn smooth.
    const loud = await measure('&grain=1&marks=1&edgeLight=2&seamStrength=1&sheen=2');
    expect(loud.busiest).toBeGreaterThan(LIMITS.busiest);
    const bare = await measure('&grain=0&marks=0&edgeLight=0&seamStrength=0');
    expect(bare.plainest).toBeLessThan(LIMITS.plainest);
    expect(errors).toEqual([]);
  });
}
