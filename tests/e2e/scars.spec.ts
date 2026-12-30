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
 * The marks are laid and measured in one page for each place, in thirty frames,
 * as many as they need to settle, and a picture of 960 by 540, which reads
 * a tenth less of the smallest marks than 1280 by 720 does: the limits are
 * far enough from what they refuse for that. All of it keeps it short in
 * software drawing.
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
    await page.setViewportSize({ width: 960, height: 540 });
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    // One page does the bare room, the full one and, in the first sector, the loud one.
    const loud = sector === 0 ? '&loud=1' : '';
    await page.goto(
      `${server.resolvedUrls!.local[0]}dev/scars.html?sector=${sector}&width=960&height=540${loud}`,
      {
        waitUntil: 'commit',
      },
    );
    await expect(page.locator('body')).toHaveAttribute('data-ready', '1', { timeout: 240_000 });
    const read = async <T>(key: string): Promise<T> =>
      JSON.parse((await page.locator('body').getAttribute(`data-${key}`)) ?? '') as T;
    const marks = await read<ScarMeasure>('measure');
    test.info().annotations.push({ type: 'measure', description: JSON.stringify(marks) });
    console.log(name, JSON.stringify(marks));
    expect(marks.changed, `${name}, marks drawn`).toBeGreaterThan(5000);
    expect(marks.lightest, `${name}, lightening the floor`).toBeLessThan(LIMITS.lightest);
    expect(marks.darkest, `${name}, darkening the floor`).toBeLessThan(LIMITS.darkest);
    // The floor is measured away from your own lamp, which dev/scars.ts leaves out.
    expect(marks.rise / dimmest, `${name}, what a mark adds, against a bullet`).toBeLessThan(
      LIMITS.brightest,
    );
    expect(marks.brightest / dimmest, `${name}, the marks, against a bullet`).toBeLessThan(
      LIMITS.duller,
    );
    // Once they are gone, the same floor shows next to nothing of them: a few pixels of what moves by itself.
    const still = await read<ScarMeasure>('still');
    expect(still.changed, `${name}, marks counted on a floor without`).toBeLessThan(100);
    expect(still.lightest, `${name}, a floor without marks`).toBeLessThan(2);
    // All of the marks are one more draw than none, however many there are.
    const [bare, full] = [await read<Cost>('bare'), await read<Cost>('cost')];
    expect(full.calls - bare.calls).toBeLessThanOrEqual(2);

    // The limits do refuse the same marks made far too strong.
    if (sector === 0) {
      const strong = await read<ScarMeasure>('loud');
      expect(
        strong.darkest > LIMITS.darkest || strong.lightest > LIMITS.lightest,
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
