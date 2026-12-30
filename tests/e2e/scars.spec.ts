import { expect, test } from 'playwright/test';
import { createServer, type ViteDevServer } from 'vite';
import type { ScarMeasure } from '../../dev/scarMeasure';
import { luminance } from '../../dev/floorMeasure';
import { PALETTE_IDS, PALETTES } from '../../src/config/palettes';
import sectors from '../../src/data/sectors.json' with { type: 'json' };
import { open, rgb, state, tuning } from './game';
import { goTo } from './run';

/**
 * Holds what a fight leaves on the floor quiet (plan, Phase 9, task 4):
 * dev/scars.html draws a room with the most marks it can hold, worst case
 * and heaped, beside the same room bare, and measures how far they stray.
 * The build leaves the dev pages out, so they are served from the source.
 *
 * Contrast is in steps of CIE lightness, of which there are 100, as in
 * floor.spec.ts. Each limit lies between the marks as they were judged good
 * and what it is there to refuse, both measured this way.
 */
const LIMITS = {
  /** The worst measures 7 to 8, with a heap of six scorches on one spot; the same marks twice as strong measure over 12. */
  lightest: 10,
  /** The worst measures 12 to 14, in the yards, whose floor is the brightest; strong ones measure over 20. */
  darkest: 16,
  /**
   * As a share of the dimmest of a bullet, a warning lane and a tier's ring.
   * What a mark adds to the floor is held to a quarter of it.
   */
  brightest: 0.25,
  /** The floor with the marks on it, on its brightest patch, is still plainly duller than it. */
  duller: 0.6,
};

const lightOf = (colour: string): number => {
  const [r, g, b] = rgb(colour);
  return luminance(r!, g!, b!);
};
/** What a mark must stay under: the dimmest enemy bullet or player bullet, the warning lanes, and the ring of an elite. */
const dimmest = Math.min(
  ...PALETTE_IDS.flatMap((id) => [PALETTES[id].enemy, PALETTES[id].player]).map(lightOf),
  lightOf(tuning.telegraph.color),
  lightOf(tuning.telegraph.eliteColor),
);

let server: ViteDevServer;
test.setTimeout(900_000);
test.beforeAll(async () => {
  server = await createServer({
    configFile: false,
    logLevel: 'error',
    optimizeDeps: { noDiscovery: true, include: [] },
    server: { host: '127.0.0.1', port: 4901, hmr: false, watch: null },
  });
  await server.listen();
});
test.afterAll(() => server.close());

interface Cost {
  readonly calls: number;
}

for (const [sector, { place, name }] of sectors.entries()) {
  test(`the marks on the floor of ${place} stay quiet, in one draw`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const measure = async (settings: string): Promise<{ marks: ScarMeasure; cost: Cost }> => {
      await page.goto(
        `${server.resolvedUrls!.local[0]}dev/scars.html?sector=${sector}${settings}`,
        {
          waitUntil: 'commit',
        },
      );
      await expect(page.locator('body')).toHaveAttribute('data-ready', '1', { timeout: 240_000 });
      const read = async (key: string): Promise<unknown> =>
        JSON.parse((await page.locator('body').getAttribute(`data-${key}`)) ?? '');
      return { marks: (await read('measure')) as ScarMeasure, cost: (await read('cost')) as Cost };
    };

    const full = await measure('');
    test.info().annotations.push({ type: 'measure', description: JSON.stringify(full.marks) });
    console.log(name, JSON.stringify(full.marks));
    expect(full.marks.changed, `${name}, marks drawn`).toBeGreaterThan(5000);
    expect(full.marks.lightest, `${name}, lightening the floor`).toBeLessThan(LIMITS.lightest);
    expect(full.marks.darkest, `${name}, darkening the floor`).toBeLessThan(LIMITS.darkest);
    // The floor is measured away from your own lamp, which dev/scars.ts leaves out.
    expect(full.marks.rise / dimmest, `${name}, what a mark adds, against a bullet`).toBeLessThan(
      LIMITS.brightest,
    );
    expect(full.marks.brightest / dimmest, `${name}, the marks, against a bullet`).toBeLessThan(
      LIMITS.duller,
    );

    const bare = await measure('&fill=0');
    expect(bare.marks.changed).toBe(0);
    // All of the marks are one more draw than none, however many there are.
    expect(full.cost.calls - bare.cost.calls).toBeLessThanOrEqual(2);

    // The limits do refuse the same marks made far too strong.
    if (sector === 0) {
      const loud = await measure('&bossDark=0.9&plateLift=3');
      expect(
        loud.marks.darkest > LIMITS.darkest || loud.marks.lightest > LIMITS.lightest,
        'strong marks',
      ).toBe(true);
    }
    expect(errors).toEqual([]);
  });
}

test('leaves marks where shots strike cover, and none when you leave the room', async ({
  page,
}) => {
  const errors = await open(page, 'seed=7&debug=1');
  await goTo(page, 0, 'fight');
  const box = await page.locator('#game canvas').boundingBox();
  if (!box) throw new Error('no canvas');
  // Fire at the room's east wall until something has struck it.
  await page.mouse.move(box.x + box.width - 4, box.y + box.height / 2);
  await page.mouse.down();
  await expect
    .poll(async () => (await state(page)).picture.fight.scars.live, { timeout: 120_000 })
    .toBeGreaterThan(0);
  const { scars } = (await state(page)).picture.fight;
  expect(scars.live).toBeLessThanOrEqual(scars.most);
  await page.mouse.up();
  await goTo(page, 0, 'bay');
  await expect.poll(async () => (await state(page)).picture.fight.scars.live).toBe(0);
  expect(errors).toEqual([]);
});
