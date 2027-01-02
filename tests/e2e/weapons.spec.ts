import { expect, test } from 'playwright/test';
import { oneShot, quietRoom, start, state, toPage, waitSteps } from './game';

test('a press fires the rail rifle at once, held it fires again, and letting go fires nothing', async ({
  page,
}) => {
  const errors = await start(page, '&debug=1');
  await quietRoom(page);
  await page.getByLabel('build.leftArm').selectOption('charge-lance');
  await page.getByLabel('build.rightArm').selectOption('');
  await expect.poll(async () => (await state(page)).build.leftArm).toBe('charge-lance');
  const { player } = await state(page);
  const aim = await toPage(page, player.x + 200, player.y);
  await page.mouse.move(aim.x, aim.y);
  await waitSteps(page, 4);
  expect((await state(page)).weapon.ready.leftArm).toBe(1);

  // A press and no more, seen from inside the page: a slow machine asks too late.
  const watch = await page.evaluateHandle(() => {
    const seen = { beams: 0, shots: 0, least: 1, done: false };
    let last = 0;
    const look = (): void => {
      const now = window.ironveil?.state();
      const beams = now?.beams ?? 0;
      seen.beams = Math.max(seen.beams, beams);
      if (beams > last) seen.shots += 1;
      last = beams;
      seen.least = Math.min(seen.least, now?.weapon.ready.leftArm ?? 1);
      if (!seen.done) requestAnimationFrame(look);
    };
    look();
    return seen;
  });
  await page.mouse.down();
  await page.mouse.up();
  await expect.poll(async () => (await watch.jsonValue()).beams).toBe(1);
  // Its coil goes dark, comes up again by itself, and nothing more is fired.
  const fired = (await state(page)).sound.played.leftShot;
  await expect.poll(async () => (await state(page)).weapon.ready.leftArm).toBe(1);
  expect((await watch.jsonValue()).least).toBeLessThan(0.3);
  await waitSteps(page, 30);
  expect((await state(page)).beams).toBe(0);
  expect((await state(page)).sound.played.leftShot).toBe(fired);
  expect((await watch.jsonValue()).shots).toBe(1);

  // Held, it goes on for as long as it is.
  await page.mouse.down();
  await waitSteps(page, 130);
  await page.mouse.up();
  expect((await watch.jsonValue()).shots).toBeGreaterThanOrEqual(3);
  expect((await state(page)).bullets.player).toBe(0);
  await watch.evaluate((seen) => (seen.done = true));
  expect(errors).toEqual([]);
});

test('each weapon fires its own pattern from the right arm, and each shot is heard', async ({
  page,
}) => {
  const errors = await start(page, '&debug=1');
  await quietRoom(page);
  // A key the game does not use starts the sound.
  await page.keyboard.press('KeyG');
  await page.getByLabel('build.leftArm').selectOption('');
  const heard = async () => (await state(page)).sound.played.rightShot;

  // One round, eight pellets, one beam.
  for (const [weapon, bullets] of [
    ['autocannon', 1],
    ['scattergun', 8],
    ['beam-cutter', 1],
  ] as const) {
    await page.getByLabel('build.rightArm').selectOption(weapon);
    await expect.poll(async () => (await state(page)).mech.guns.rightArm?.patternId).toBe(weapon);
    const before = await heard();
    expect(await oneShot(page), weapon).toBe(bullets);
    await expect.poll(heard).toBeGreaterThan(before);
  }
  // The beam ends at its range, 220 px, long before the wall 600 px away.
  expect((await waitSteps(page, 20)).bullets.player).toBe(0);

  // The rail rifle's beam is there at once, and is heard.
  await page.getByLabel('build.rightArm').selectOption('charge-lance');
  await expect.poll(async () => (await state(page)).build.rightArm).toBe('charge-lance');
  const before = await heard();
  const { player } = await state(page);
  const aim = await toPage(page, player.x + 200, player.y);
  await page.mouse.move(aim.x, aim.y);
  await page.mouse.down();
  await expect.poll(heard).toBeGreaterThan(before);
  await page.mouse.up();
  expect(errors).toEqual([]);
});
