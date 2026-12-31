import { expect, test } from 'playwright/test';
import { bayOf, openBayOnDrop, pressAndWait } from './bay';
import { start, state } from './game';

/** A modified part shown from the floor has the most to say: its button must stay clear of the totals. */
for (const [width, height] of [
  [960, 540],
  [1280, 720],
  [1366, 768],
] as const) {
  test(`at ${width} by ${height}, a modified part from the floor leaves the panel clear of the totals, and the slots of the lines below`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    const errors = await start(page, '&build=heavy&debug=1&quality=low');
    // Legs that carry too little for all this: the build's own six would carry it.
    await page.getByLabel('build.legs').selectOption('biped-legs');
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
        heading: top('.bay-head').bottom,
        slots: top('.bay-slots'),
        aside: top('.bay-aside').top,
      };
    });
    expect(edge.equip).toBeLessThan(edge.totals);
    expect(edge.note).toBeLessThanOrEqual(edge.totals);
    // So heavy a build is over the limit, which takes a line more under the slots.
    await expect(page.locator('.bay-cost')).toContainText('over the limit');
    expect(edge.slots.top).toBeGreaterThanOrEqual(edge.heading);
    expect(edge.slots.bottom).toBeLessThanOrEqual(edge.aside);
    // Shown for the other arm, it has a part to replace, and says so under the button.
    await pressAndWait(page, 'Digit3', await state(page));
    for (let i = 0; i < 6 && (await bay.name.textContent()) !== 'Piercing rotary cannon'; i++) {
      await page.keyboard.press('ArrowRight');
      await page.waitForTimeout(300);
    }
    await expect(bay.name).toHaveText('Piercing rotary cannon');
    const note = page.locator('.bay-note');
    await expect(note).toContainText('Replaces');
    const { y, height: tall } = (await note.boundingBox())!;
    expect(y + tall).toBeLessThanOrEqual(edge.totals);
    expect(errors).toEqual([]);
  });
}
