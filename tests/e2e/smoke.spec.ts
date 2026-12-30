import { expect, test } from 'playwright/test';
import { start, state, tuning, viewToPage } from './game';

// Handover Phase 0: load the page, wait two seconds, fail on any console
// error, and save a screenshot.
const BOOT_WAIT_MS = 2000;
const SEED = 12345;

test('the game boots without console errors', async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });
  page.on('pageerror', (error) => errors.push(`uncaught: ${error.message}`));

  await page.goto(`./?seed=${SEED}&mode=sandbox&scenes=0`);
  await expect(page.locator('#game canvas')).toBeVisible();
  await page.waitForTimeout(BOOT_WAIT_MS);

  const screenshot = testInfo.outputPath('smoke.png');
  await page.screenshot({ path: screenshot });
  await testInfo.attach('screenshot', { path: screenshot, contentType: 'image/png' });

  expect(errors).toEqual([]);
  expect(new URL(page.url()).searchParams.get('seed')).toBe(String(SEED));
});

// Plan task 11: a longer smoke test. It plays for three seconds as a player
// would, walking a square, dashing about once a second, and firing all the
// while as the aim sweeps round. It fails on any error, or if the game is not
// drawing with WebGL.
const PLAY_MS = 3000;
/** How often it turns, moves the aim and reads the game. */
const BEAT_MS = 250;
/**
 * It plays a set number of beats, not until a deadline, so a slow machine
 * plays them all, taking longer.
 */
const BEATS = PLAY_MS / BEAT_MS;
const WALK_KEYS = ['KeyW', 'KeyD', 'KeyS', 'KeyA'];
/** It dashes on every fourth beat, as the dash recharges in 0.9 s. */
const DASH_EVERY = 4;
/** How far from the middle of the view the aim point circles, in game pixels. */
const AIM_RADIUS = 160;
/**
 * How far the aim point moves round each beat: a fifth of the circle, so it
 * points into every quarter within five beats.
 */
const AIM_TURN = (2 * Math.PI) / 5;
/** It fires the pulse once, on this beat, after the first dash. */
const PULSE_BEAT = 2;

/** Which quarter of the circle an angle points into: 0 to 3. */
const quarter = (angle: number): number =>
  Math.floor((((angle % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) / (Math.PI / 2));

test('the game plays the light build for three seconds, drawing with WebGL', async ({
  page,
}, testInfo) => {
  // Two arms, hover legs and the pulse.
  const errors = await start(page, '&build=light');
  const first = await state(page);
  expect(first.renderer).toBe('WebGL');

  const aimPoint = (beat: number) =>
    viewToPage(
      page,
      tuning.view.width / 2 + AIM_RADIUS * Math.cos(beat * AIM_TURN),
      tuning.view.height / 2 + AIM_RADIUS * Math.sin(beat * AIM_TURN),
    );
  const firstAim = await aimPoint(0);
  await page.mouse.move(firstAim.x, firstAim.y);
  await page.mouse.down();

  let farthest = 0;
  let mostBullets = 0;
  let dashed = false;
  // Noted as it plays: once a hit takes the back part offline, there is no pulse to count.
  let pulses = 0;
  const quarters = new Set<number>();
  for (let beat = 0; beat < BEATS; beat++) {
    const key = WALK_KEYS[beat % WALK_KEYS.length]!;
    await page.keyboard.down(key);
    if (beat % DASH_EVERY === 1) await page.keyboard.press('Space');
    if (beat === PULSE_BEAT) await page.keyboard.press('KeyQ');
    const aim = await aimPoint(beat);
    await page.mouse.move(aim.x, aim.y, { steps: 3 });
    await page.waitForTimeout(BEAT_MS);
    await page.keyboard.up(key);

    const now = await state(page);
    const { x, y, aim: angle, dashing, dashCharge } = now.player;
    farthest = Math.max(farthest, Math.hypot(x - first.player.x, y - first.player.y));
    mostBullets = Math.max(mostBullets, now.bullets.player);
    dashed ||= dashing || dashCharge < 1;
    pulses = Math.max(pulses, now.pulse?.fired ?? 0);
    quarters.add(quarter(angle));
  }
  await page.mouse.up();

  const last = await state(page);
  const screenshot = testInfo.outputPath('played.png');
  await page.screenshot({ path: screenshot });
  await testInfo.attach('after three seconds', { path: screenshot, contentType: 'image/png' });

  expect(last.renderer).toBe('WebGL');
  expect(last.tick - first.tick, 'steps run').toBeGreaterThan(0);
  expect(farthest, 'how far the mech got from where it started').toBeGreaterThan(50);
  expect(quarters.size, 'quarters of the circle the aim pointed into').toBeGreaterThanOrEqual(3);
  expect(mostBullets, 'your bullets in flight at once').toBeGreaterThan(0);
  expect(last.weapon.sinceShot).not.toBeNull();
  expect(dashed, 'whether the mech dashed').toBe(true);
  expect(last.sound.context).toBe('running');
  expect(last.sound.played.leftShot, 'shots from the left arm').toBeGreaterThan(0);
  expect(last.sound.played.rightShot, 'shots from the right arm').toBeGreaterThan(0);
  expect(pulses, 'pulses').toBe(1);
  expect(errors).toEqual([]);
});
