import { expect, test, type Page } from 'playwright/test';
import type { TestState } from '../../src/game/testHook';
import { keepAimAt } from './foes';
import { openContent, state, waitSteps } from './game';
import { goTo, untilRun } from './run';
import { hudShown, listening, openScenes, over, playing, scene, share } from './scenes';

/** The entrances and the ends of the bosses, in a real page (plan, Phase 11). */

/** A slow machine takes long over a scene: it leaves none of it out. */
const LONG = 90_000;

/** A run whose sector's boss is the Gatekeeper, past its landing. */
async function openRun(page: Page): Promise<string[]> {
  const errors = await openScenes(page, 'seed=7&debug=1&quality=low', 'skid');
  await page.locator('#stage').click({ force: true });
  await playing(page, null);
  await page.getByRole('checkbox', { name: 'invulnerable' }).check();
  return errors;
}

/** What a scene must leave as it was. */
const kept = ({ tick, player, enemies, bullets, salvage, run }: TestState) => ({
  ...{ tick, player, enemies, bullets, salvage },
  // Seconds are not steps: the run's own clock is.
  run,
});

const met = (page: Page): Promise<string[]> =>
  page.evaluate(
    () =>
      (JSON.parse(localStorage.getItem('ironveil.save')!) as { settings: { entrances: string[] } })
        .settings.entrances,
  );

test('a boss is shown in as its doors lock, named, and handed to the fight as it was', async ({
  page,
}) => {
  test.slow();
  const errors = await openRun(page);
  await page.keyboard.press('KeyQ');
  await expect.poll(async () => (await state(page)).sound.music?.volume ?? 0).toBeGreaterThan(0.05);
  await goTo(page, 0, 'boss');
  await playing(page, 'gatekeeper-in', LONG);
  const before = await state(page);
  expect(before.run).toMatchObject({ phase: 'fighting', boss: { id: 'gatekeeper' } });
  await expect(over(page)).toBeVisible();
  expect(await hudShown(page)).toBe(0);
  // The music goes before it, and is not back until the fight is.
  await expect.poll(async () => (await state(page)).sound.music!.volume).toBeLessThan(0.02);
  await expect
    .poll(async () => (await scene(page))?.words, { timeout: LONG })
    .toContain('GATEKEEPER');
  const during = await state(page);
  expect(during.cutscene.playing).toBe('gatekeeper-in');
  expect(kept(during)).toEqual(kept(before));

  await playing(page, null, LONG);
  const after = await waitSteps(page, 5);
  expect(after.cutscene).toMatchObject({ played: 2, skipped: 1, words: '' });
  expect(await hudShown(page)).toBe(1);
  expect([after.enemies[0]!.x, after.enemies[0]!.y]).toEqual([
    before.enemies[0]!.x,
    before.enemies[0]!.y,
  ]);
  await expect.poll(async () => (await state(page)).sound.music!.volume).toBeGreaterThan(0.05);
  expect(await met(page)).toEqual(['gatekeeper']);

  // Met again, it has the short of the same scene, which a press ends and which does nothing else.
  // Drawn out, as a slow machine may be late with the press.
  await page.getByLabel('scenes.briefMs', { exact: true }).fill('8000');
  await goTo(page, 0, 'fight');
  await goTo(page, 0, 'boss');
  await playing(page, 'gatekeeper-in', LONG);
  expect(await share(page)).toBeGreaterThan(0.3);
  const canvas = (await page.locator('#game canvas').boundingBox())!;
  await page.mouse.move(canvas.x + canvas.width / 3, canvas.y + canvas.height / 2);
  await listening(page, LONG);
  await page.mouse.down();
  await playing(page, null, 5_000);
  const pressed = await waitSteps(page, 15);
  expect(pressed.cutscene).toMatchObject({ played: 3, skipped: 2 });
  expect(pressed.bullets.player).toBe(0);
  await page.mouse.up();
  expect(await met(page)).toEqual(['gatekeeper']);
  expect(errors).toEqual([]);
});

test('its end plays once it is destroyed, and its parts lie there after it', async ({ page }) => {
  test.slow();
  const errors = await openRun(page);
  await goTo(page, 0, 'boss');
  await playing(page, 'gatekeeper-in', LONG);
  await listening(page, LONG);
  await page.keyboard.press('KeyG');
  await playing(page, null, 5_000);
  await openContent(page, 'enemies.json');
  await page.getByLabel('gatekeeper.health', { exact: true }).fill('3');
  await expect.poll(async () => (await state(page)).enemies[0]?.active).toBe(true);
  const letGo = await keepAimAt(page, 'gatekeeper');
  await page.locator('#game').click();
  await page.mouse.down();
  await playing(page, 'gatekeeper-out', LONG);
  // The trigger is still held: that is no press, and it goes on.
  const before = await state(page);
  expect(before.run).toMatchObject({ phase: 'fighting', boss: null });
  expect(before.bullets.enemy).toBe(0);
  const floor = before.salvage.length;
  await expect.poll(() => share(page), { timeout: LONG }).toBeGreaterThan(0.5);
  expect(kept(await state(page))).toEqual(kept(before));
  await page.mouse.up();
  await letGo();
  await playing(page, null, LONG);
  // It falls on where it was, as ever, and only then are its parts there.
  const { run } = await state(page);
  expect(run!.phase).toBe('fighting');
  await untilRun(page, 'the fight is won', ({ phase }) => phase === 'cleared');
  const after = await waitSteps(page, 5);
  expect(after.salvage.length).toBeGreaterThan(floor);
  expect(after.cutscene).toMatchObject({ playing: null, played: 3 });
  expect(errors).toEqual([]);
});

test('with the setting off a boss comes as it ever did', async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem('ironveil.save', JSON.stringify({ settings: { cutscenes: false } })),
  );
  await page.goto('./?seed=7&debug=1&quality=low');
  await expect.poll(async () => (await state(page)).tick).toBeGreaterThan(0);
  await goTo(page, 0, 'boss');
  const { tick } = await untilRun(page, 'the boss comes', (run) => run.boss !== null).then(() =>
    state(page),
  );
  const { cutscene, tick: later } = await waitSteps(page, 20);
  expect(later).toBeGreaterThanOrEqual(tick + 20);
  expect(cutscene).toMatchObject({ playing: null, played: 0 });
  expect(await hudShown(page)).toBe(1);
});
