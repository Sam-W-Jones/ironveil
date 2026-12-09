import { expect, test, type Page } from 'playwright/test';
import {
  colourAt,
  freeze,
  near,
  openContent,
  quietRoom,
  rgb,
  start,
  state,
  tuning,
  unfreeze,
  viewToPage,
} from './game';

/** The colour at a point on the heat bar, `along` px from its left end. */
async function heatBarAt(page: Page, along: number): Promise<number[]> {
  const { margin, dashHeight, barGap, heatHeight } = tuning.hud;
  const y = tuning.view.height - margin - dashHeight - barGap - heatHeight / 2;
  return colourAt(page, await viewToPage(page, margin + along, y));
}

test('the panel shows the budgets, and a hot part puts a floor on the heat bar', async ({
  page,
}) => {
  const errors = await start(page, '&debug=1');
  await quietRoom(page);
  const status = page.locator('#debug-panel .status');
  await expect(status).toContainText('power 4/10 · heat load 0');
  await expect(status).toContainText('weight 7/12');

  // The scattergun adds 8 standing heat: the heat rises to it at once, and
  // the left end of the heat bar shows it in a colour of its own.
  await page.getByLabel('build.rightArm').selectOption('scattergun');
  await expect(status).toContainText('power 7/10 · heat load 8');
  await expect.poll(async () => (await state(page)).weapon.heat).toBe(8);
  await freeze(page);
  expect(near(await heatBarAt(page, 2), rgb(tuning.hud.heatFloorColor))).toBe(true);
  expect(near(await heatBarAt(page, 20), rgb(tuning.hud.trackColor))).toBe(true);
  await unfreeze(page);

  // Legs that carry 5 under 11 weight: 6 over, 24% slower.
  await openContent(page, 'parts.json');
  await page.getByLabel('biped-legs.carry').fill('5');
  await expect(status).toContainText('weight 11/5 · speed 76%');
  const { mech } = await state(page);
  expect(mech.player.moveSpeed).toBeCloseTo(220 * 0.76, 9);
  expect(mech.dash.distance).toBeCloseTo(140 * 0.76, 9);

  // The panel fits past the power limit, so any build can be tried, and
  // says when a build is over it.
  await page.getByLabel('fission-core.powerSupply').fill('5');
  await expect(status).toContainText('power 7/5, over');
  await page.getByLabel('build.leftArm').selectOption('scattergun');
  await expect.poll(async () => (await state(page)).build.leftArm).toBe('scattergun');
  await expect(status).toContainText('power 8/5, over');
  expect(errors).toEqual([]);
});
