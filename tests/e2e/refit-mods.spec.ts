import { expect, test } from 'playwright/test';
import { bayOf, openBayOnDrop, pressAndWait } from './bay';
import { start, state } from './game';

/** A modified part shown from the floor has the most to say: its button must stay clear of the totals. */
for (const [width, height] of [
  [960, 540],
  [1366, 768],
] as const) {
  test(`at ${width} by ${height}, a modified part from the floor leaves its button and note clear of the totals`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    const errors = await start(page, '&debug=1&quality=low');
    await page.getByLabel('build.rightArm').selectOption('rotary-cannon+piercing');
    await expect
      .poll(async () => (await state(page)).build.rightArm)
      .toBe('rotary-cannon+piercing');
    await openBayOnDrop(page);
    // The panel takes a third of the page: put it away. Taking the part out shows it from the floor.
    await page.keyboard.press('Backquote');
    await pressAndWait(page, 'Digit4', await state(page));
    await pressAndWait(page, 'KeyX', await state(page));
    const bay = bayOf(page);
    await expect(bay.name).toHaveText('Piercing rotary cannon');
    await expect(page.locator('.bay-modline')).toBeVisible();
    await expect(page.locator('.bay-vs')).toContainText('Against the plain rotary cannon');
    await expect(page.locator('.bay-vs')).toContainText('Pierces +1');
    const edge = await page.evaluate(() => {
      const top = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
      return {
        note: top('.bay-note').bottom,
        equip: top('.bay-equip').bottom,
        totals: top('.bay-totals').top,
      };
    });
    expect(edge.equip).toBeLessThan(edge.totals);
    expect(edge.note).toBeLessThanOrEqual(edge.totals);
    expect(errors).toEqual([]);
  });
}
