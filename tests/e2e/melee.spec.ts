import { expect, test } from 'playwright/test';
import { guardSpan, hudRows } from '../../src/game/hudLayout';
import { aimAtEnemy, fit, gapTo, oneHusk, poll, tapKey, theEnemy } from './foes';
import {
  freeze,
  hudPixel,
  near,
  quietRoom,
  rgb,
  start,
  state,
  thickBars,
  tuning,
  unfreeze,
} from './game';

/** Guard, the melee arms and the Rush pack, through the real page (plan, Phase 12). */

test('a weight that swings hurts what is near and gives guard, a strip over the pips', async ({
  page,
}) => {
  test.slow();
  const errors = await start(page, '&debug=1');
  await quietRoom(page);
  await thickBars(page);
  await page.getByLabel('guardLook.stripHeight').fill('6');
  await fit(page, { leftArm: 'wrecking-ball', rightArm: '' });
  expect((await state(page)).guard.most).toBe(tuning.guard.perArm);
  await oneHusk(page, { range: 40 });
  await poll(async () => {
    const { enemy, now } = await theEnemy(page);
    return gapTo(now, enemy);
  }).toBeLessThan(80);
  await aimAtEnemy(page);
  await page.mouse.down();
  await poll(async () => (await state(page)).guard.segments).toBe(tuning.guard.perArm);

  await freeze(page);
  // It looks at whatever there is once the page has stopped, as they come and go.
  const { segments, most } = (await state(page)).guard;
  const look = { ...tuning, guardLook: { ...tuning.guardLook, stripHeight: 6 } };
  const strip = guardSpan({ ...look, hud: { ...look.hud, pipHeight: 8 } }, hudRows(false), 0, most);
  const middle = [strip.x + strip.width / 2, strip.y + strip.height / 2] as const;
  expect(segments).toBeGreaterThan(0);
  expect(near(await hudPixel(page, ...middle), rgb(tuning.guardLook.stripColor))).toBe(true);
  await unfreeze(page);
  await page.mouse.up();

  // Without a melee arm there is none.
  await fit(page, { leftArm: 'autocannon' });
  await poll(async () => (await state(page)).guard).toEqual({ segments: 0, most: 0 });
  expect(errors).toEqual([]);
});

test('Q with a Rush pack takes the mech to the enemy, and its arms strike', async ({ page }) => {
  test.slow();
  const errors = await start(page, '&debug=1');
  await quietRoom(page);
  await fit(page, { leftArm: 'pile-driver', rightArm: '', back: 'rush-pack' });
  // It comes near enough to be flown at, and no nearer.
  await oneHusk(page, { range: 200 });
  await poll(async () => {
    const { enemy, now } = await theEnemy(page);
    return gapTo(now, enemy);
  }).toBeLessThan(260);
  const { enemy, now } = await theEnemy(page);
  const { health } = enemy;
  await aimAtEnemy(page);
  await tapKey(page, 'KeyQ');
  await poll(async () => (await theEnemy(page)).enemy.health).toBeLessThan(health);
  const after = await theEnemy(page);
  expect(after.now.ability).toMatchObject({ kind: 'rush' });
  expect(after.now.player.x === now.player.x && after.now.player.y === now.player.y).toBe(false);
  expect(errors).toEqual([]);
});
