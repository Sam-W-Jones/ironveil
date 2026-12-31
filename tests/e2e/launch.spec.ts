import { expect, test, type Page } from 'playwright/test';
import { defaultTuning } from '../../src/config/tuning';
import { drawLaunch } from '../../src/launch/draw';
import launchesFile from '../../src/data/launches.json' with { type: 'json' };
import scenesFile from '../../src/data/scenes.json' with { type: 'json' };
import { noMemory } from '../../src/launch/memory';
import { parseLaunches } from '../../src/launch/schema';
import { state, waitSteps } from './game';
import { choose, openTitle, setting, untilMenu } from './menus';
import { playing } from './scenes';

/**
 * The launch from the ship (plan, Phase 11): words and a picture before a new run.
 * ?launch=N fixes its draw, and ?launchstep=N makes each frame count for N ms, so that
 * a machine that draws a few frames a second does not take a minute over it.
 */

const launches = parseLaunches(launchesFile);
const FAST = '&launchstep=400';
const launch = (page: Page) => page.evaluate(() => window.ironveil?.state()?.launch ?? null);
const whenOf = (id: string) => launches.find((set) => set.id === id)?.when;

/** Begins a run with the standard build from the title, and waits for the launch to come up. */
async function begin(page: Page): Promise<void> {
  await choose(page, 'New run');
  await choose(page, 'Standard');
  await untilMenu(page, null);
  await expect.poll(() => launch(page)).not.toBeNull();
}

/** Waits until a press is no longer taken for the one that chose the run. */
const untilArmed = (page: Page) =>
  expect
    .poll(async () => (await launch(page))?.elapsedMs ?? 99999)
    .toBeGreaterThan(defaultTuning().launch.armMs + 100);

/** Ends the run from the pause menu, which counts as a run ended from the menu. */
async function endFromMenu(page: Page): Promise<void> {
  await page.keyboard.press('Escape');
  await choose(page, 'End the run');
  await choose(page, 'Press again');
  await expect(page.getByRole('dialog', { name: 'The end of the run' })).toBeVisible();
}

test('plays on New run, with its words on the page, and then the run begins', async ({ page }) => {
  const errors = await openTitle(page, `?scenes=1&launch=5${FAST}`);
  await begin(page);
  const first = (await launch(page))!;
  expect(whenOf(first.set)).toBe('first');
  expect((await state(page)).picture.showing).toBe('launch');
  const dialog = page.getByRole('dialog', { name: 'Launch' });
  await expect(dialog).toBeVisible();
  // One line at a time, named, and given once to a screen reader.
  await expect(dialog.locator('.launch-text')).not.toBeEmpty();
  await expect(dialog.locator('.launch-live')).toContainText('Control:');
  const text = launches.find((set) => set.id === first.set)!.lines.map((line) => line.text);
  await expect
    .poll(async () => text.includes((await dialog.locator('.launch-text').textContent()) ?? ''))
    .toBe(true);
  // The simulation waits: no step runs while it plays.
  expect((await state(page)).tick).toBe(0);
  await page.waitForTimeout(600);
  expect((await state(page)).tick).toBe(0);
  const seed = (await state(page)).run!.seed;
  // It ends by itself, and the run is as it was made.
  await expect.poll(() => launch(page), { timeout: 120_000 }).toBeNull();
  await expect(dialog).toHaveCount(0);
  expect((await state(page)).picture.showing).toBe('fight');
  const { run } = await waitSteps(page, 5);
  expect(run!.seed).toBe(seed);
  expect(errors).toEqual([]);
});

test('puts its words large and plain on a plate, up long enough to read, and larger with Large text', async ({
  page,
}) => {
  // A frame counts for 100 ms here, so that a look at it is close to the time.
  await openTitle(page, '?scenes=1&launch=5&launchstep=100');
  await begin(page);
  const text = page.locator('.launch-text');
  await expect(text).not.toBeEmpty();
  const look = () =>
    text.evaluate((e) => {
      const style = getComputedStyle(e);
      const plate = getComputedStyle(e.parentElement!);
      // The page may be drawn scaled: what the player sees is what counts.
      const shown = e.getBoundingClientRect().width / (e as HTMLElement).offsetWidth;
      return {
        px: Number.parseFloat(style.fontSize) * shown,
        weight: Number(style.fontWeight),
        plate: plate.backgroundColor,
        box: e.parentElement!.getBoundingClientRect().toJSON() as Record<string, number>,
      };
    });
  // At 1280 by 720: about 30 px, firm, and on a dark plate that is not under the middle of the picture.
  const normal = await look();
  expect(normal.px).toBeGreaterThanOrEqual(28);
  expect(normal.weight).toBeGreaterThanOrEqual(500);
  expect(normal.plate).toMatch(/^rgba\(5, 5, 7, 0\.8/);
  expect(normal.box.top! + normal.box.height!).toBeGreaterThan(720 * 0.7);
  // Each line is up for 2.4 s at the least, and there is a pause between one and the next.
  const seen = new Map<number, number>();
  const until = Date.now() + 100_000;
  while (Date.now() < until && seen.size < 3) {
    const now = await launch(page);
    if (!now) break;
    if (now.line >= 0 && !seen.has(now.line)) seen.set(now.line, now.elapsedMs);
    await page.waitForTimeout(40);
  }
  const starts = [...seen.entries()].sort(([a], [b]) => a - b).map(([, at]) => at);
  expect(starts.length).toBeGreaterThanOrEqual(2);
  starts.slice(1).forEach((at, i) => expect(at - starts[i]!).toBeGreaterThanOrEqual(2400));
});

test('is a third larger with Large text', async ({ page }) => {
  // The debug panel takes part of the window, so the picture is smaller than the window.
  await openTitle(page, `?scenes=1&launch=5&debug=1${FAST}`);
  const { largeScale, launchMinPx } = defaultTuning().words;
  await page.getByLabel('words.scale', { exact: true }).fill(String(largeScale));
  await begin(page);
  const text = page.locator('.launch-text');
  await expect(text).not.toBeEmpty();
  const { px, wide, high } = await text.evaluate((e) => {
    const { width, height } = e.closest('.launch')!.getBoundingClientRect();
    return { px: Number.parseFloat(getComputedStyle(e).fontSize), wide: width, high: height };
  });
  // The size the sheet works out: 39 of its 1672 by 941 layout, a third larger, and never under the least.
  const u = Math.min(wide / 1672, high / 941);
  expect(px).toBeCloseTo(Math.max(launchMinPx * largeScale, 39 * u * largeScale), 0);
  expect(px).toBeGreaterThanOrEqual(launchMinPx * largeScale);
});

test('says something else after a run that was ended, and again on the same seed', async ({
  page,
}) => {
  await openTitle(page, `?scenes=1&launch=9${FAST}`);
  await begin(page);
  await untilArmed(page);
  await page.keyboard.press('Space');
  await expect.poll(() => launch(page)).toBeNull();
  await waitSteps(page, 3);
  await endFromMenu(page);
  await choose(page, 'New run');
  await expect.poll(() => launch(page)).not.toBeNull();
  const after = (await launch(page))!;
  expect(['ended', 'any']).toContain(whenOf(after.set));
  expect(after.set).not.toBe('first-frame');
  await untilArmed(page);
  await page.keyboard.press('Space');
  await expect.poll(() => launch(page)).toBeNull();
  const { run } = await waitSteps(page, 3);
  await endFromMenu(page);
  await choose(page, 'Same seed');
  await expect.poll(() => launch(page)).not.toBeNull();
  expect((await state(page)).run!.seed).toBe(run!.seed);
  const again = (await launch(page))!;
  // The set heard a moment ago waits for the others that fit to be heard.
  expect(again.set).not.toBe(after.set);
});

test('is skipped whole by a key, and that key does nothing in the run', async ({ page }) => {
  // Slow, so that the first press comes before it is armed.
  await openTitle(page, `?scenes=1&launch=3&launchstep=40`);
  await begin(page);
  // A press that comes with the choice of the run does not skip it.
  await page.keyboard.press('Enter');
  expect(await launch(page)).not.toBeNull();
  await untilArmed(page);
  const before = (await state(page)).player;
  await page.keyboard.down('KeyD');
  await expect.poll(() => launch(page)).toBeNull();
  await expect(page.getByRole('dialog', { name: 'Launch' })).toHaveCount(0);
  await waitSteps(page, 20);
  const after = await state(page);
  expect(after.picture.showing).toBe('fight');
  // D went down in the launch, so the mech does not walk.
  expect(after.player.x).toBeCloseTo(before.x, 0);
  expect(after.player.y).toBeCloseTo(before.y, 0);
  await page.keyboard.up('KeyD');
});

test('is skipped by a click, which fires nothing in the run', async ({ page }) => {
  await openTitle(page, `?scenes=1&launch=3${FAST}`);
  await begin(page);
  await untilArmed(page);
  await page.mouse.click(640, 360);
  await expect.poll(() => launch(page)).toBeNull();
  await waitSteps(page, 15);
  expect((await state(page)).bullets.player).toBe(0);
});

test('is not skipped by a key for something else, or by the click that comes back to it', async ({
  page,
}) => {
  await openTitle(page, `?scenes=1&launch=3&launchstep=40`);
  await begin(page);
  await untilArmed(page);
  for (const key of ['CapsLock', 'AudioVolumeUp', 'F9', 'Shift']) await page.keyboard.press(key);
  await page.evaluate(() => {
    window.dispatchEvent(new Event('focus'));
    document.elementFromPoint(400, 300)!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  await page.waitForTimeout(400);
  expect(await launch(page)).not.toBeNull();
  await page.mouse.click(400, 300);
  await expect.poll(() => launch(page)).toBeNull();
});

test('is skipped by a controller button', async ({ page }) => {
  await page.addInitScript(() => {
    const buttons = Array.from({ length: 17 }, () => ({
      pressed: false,
      touched: false,
      value: 0,
    }));
    (window as unknown as { pad: unknown }).pad = { buttons };
    navigator.getGamepads = () =>
      [
        { axes: [0, 0, 0, 0], buttons, connected: true, mapping: 'standard', id: 't', index: 0 },
      ] as never;
  });
  await openTitle(page, `?scenes=1&launch=3${FAST}`);
  await begin(page);
  await untilArmed(page);
  await page.evaluate(() => {
    (window as unknown as { pad: { buttons: { pressed: boolean }[] } }).pad.buttons[2]!.pressed =
      true;
  });
  await expect.poll(() => launch(page)).toBeNull();
});

test('says how it is skipped until one has been skipped, or watched to its end', async ({
  page,
}) => {
  await openTitle(page, `?scenes=1&launch=3${FAST}`);
  await begin(page);
  const hint = page.locator('.launch-skip');
  await expect(hint).toBeVisible();
  await untilArmed(page);
  await page.keyboard.press('Space');
  await expect.poll(() => launch(page)).toBeNull();
  await waitSteps(page, 3);
  await endFromMenu(page);
  await choose(page, 'New run');
  await expect.poll(() => launch(page)).not.toBeNull();
  await expect(page.locator('.launch-text')).not.toBeEmpty();
  await expect(hint).toHaveCount(0);
});

test('is off when the setting says so, and when the address says so', async ({ page }) => {
  await openTitle(page, `?scenes=1&launch=3${FAST}`);
  await choose(page, 'Settings');
  await setting(page, 'Cutscenes').click();
  await page.keyboard.press('Escape');
  await untilMenu(page, 'title');
  await choose(page, 'New run');
  await choose(page, 'Standard');
  await untilMenu(page, null);
  expect(await launch(page)).toBeNull();
  const { picture } = await waitSteps(page, 5);
  expect(picture.showing).toBe('fight');
});

test('is off with scenes=0 in the address, whatever the setting says', async ({ page }) => {
  await openTitle(page, `?scenes=0&launch=3${FAST}`);
  await choose(page, 'New run');
  await choose(page, 'Standard');
  await untilMenu(page, null);
  expect(await launch(page)).toBeNull();
  await waitSteps(page, 5);
});

test('does not come before Continue, or a seed in the address', async ({ page }) => {
  await openTitle(page, `?scenes=1&launch=3${FAST}`);
  await begin(page);
  await untilArmed(page);
  await page.keyboard.press('Space');
  await expect.poll(() => launch(page)).toBeNull();
  await waitSteps(page, 3);
  await page.keyboard.press('Escape');
  await choose(page, 'Leave to the title');
  await untilMenu(page, 'title');
  await choose(page, 'Continue');
  await untilMenu(page, null);
  expect(await launch(page)).toBeNull();
  await waitSteps(page, 3);

  await page.goto('./?scenes=1&seed=4242');
  await expect.poll(async () => (await state(page)).tick).toBeGreaterThan(0);
  expect(await launch(page)).toBeNull();
  expect((await state(page)).run!.seed).toBe(4242);
});

test('has made the run before it plays, so a reload in the middle takes it up', async ({
  page,
}) => {
  await openTitle(page, `?scenes=1&launch=3&launchstep=20`);
  await begin(page);
  const seed = (await state(page)).run!.seed;
  expect((await state(page)).tick).toBe(0);
  await page.reload();
  await untilMenu(page, 'title');
  await choose(page, 'Continue');
  await untilMenu(page, null);
  expect(await launch(page)).toBeNull();
  const { run } = await waitSteps(page, 3);
  expect(run!.seed).toBe(seed);
});

test('plays with reduced motion, in still shots, with its words as ever', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openTitle(page, `?scenes=1&launch=3${FAST}`);
  await begin(page);
  await expect(page.locator('.launch-text')).not.toBeEmpty();
  // Noted at every frame: a quick machine is through a picture in less time than there is between two looks from here.
  const shots = await page.evaluate(
    () =>
      new Promise<string[]>((done) => {
        const seen = new Set<string>();
        const look = () => {
          const now = window.ironveil?.state()?.launch;
          if (!now) return done([...seen]);
          // Before its second frame it may not have drawn anything yet.
          if (now.elapsedMs > 0) seen.add(now.shot);
          requestAnimationFrame(look);
        };
        look();
      }),
  );
  // Five pictures that do not move, in the order the launch has them.
  expect(shots).toEqual(['stand', 'eyes', 'rails', 'out', 'over', 'under']);
  await waitSteps(page, 3);
});

test('is now and then an odd one, staged as the others are', async ({ page }) => {
  const sets = launches;
  const facts = { ending: 'first', place: null, enemy: null, exposure: 0 } as const;
  const memory = { ...noMemory(), launches: 9 };
  let seed = 0;
  while (!drawLaunch(sets, facts, memory, defaultTuning().launch, seed).plan.set.odd) seed++;
  await page.addInitScript(
    (memory) => localStorage.setItem('ironveil.launch', memory),
    JSON.stringify(memory),
  );
  const errors = await openTitle(page, `?scenes=1&launch=${seed}${FAST}`);
  await begin(page);
  const now = (await launch(page))!;
  expect(now.odd).toBe(true);
  expect(now.quirk).not.toBeNull();
  await expect(page.locator('.launch-text')).not.toBeEmpty();
  await expect.poll(() => launch(page), { timeout: 120_000 }).toBeNull();
  await waitSteps(page, 3);
  expect(errors).toEqual([]);
});

test('watched to its end, it goes straight on into the landing, with no dark between', async ({
  page,
}) => {
  const errors = await openTitle(page, `?scenes=1&launch=3${FAST}`);
  // What each frame of the landing shows, how much of the picture is up, and how loud the run's music is.
  await page.evaluate(() => {
    const log: { share: number; up: number; music: number }[] = [];
    Object.assign(window, { log });
    const look = (): void => {
      requestAnimationFrame(look);
      const now = window.ironveil?.state();
      if (!now || now.menu || !now.cutscene.playing) return;
      const up = document.getElementById('stage')?.style.opacity || '1';
      log.push({
        ...{ share: now.cutscene.share, up: Number(up) },
        music: now.sound.music?.volume ?? 0,
      });
    };
    look();
  });
  await begin(page);
  await playing(page, 'first-landing');
  await playing(page, null);
  const log = await page.evaluate(
    () => (window as unknown as { log: { share: number; up: number; music: number }[] }).log,
  );
  const scene = scenesFile.scenes.find(({ id }) => id === 'first-landing')!;
  expect(log[0]!.share).toBeGreaterThanOrEqual(scene.joins! - 0.001);
  expect(log[0]!.share).toBeLessThan(0.3);
  expect(Math.min(...log.map(({ up }) => up))).toBe(1);
  // The run's music has waited for the blow, and has come in before the end of the scene.
  const blow = scene.cues.find(({ kind }) => kind === 'blow')!.at;
  const before = log.filter(({ share }) => share < blow);
  expect(before.every(({ music }) => music < 0.001)).toBe(true);
  expect(log.at(-1)!.music).toBeGreaterThan(0.01);
  expect((await state(page)).cutscene).toMatchObject({ played: 1, skipped: 0 });
  expect(errors).toEqual([]);
});

test('hands over to the landing, and that to the run, each to a press of its own', async ({
  page,
}) => {
  const errors = await openTitle(page, `?scenes=1&landing=burn&launch=3${FAST}`);
  // What has the picture in each frame, and what can be heard of the mech's legs meanwhile.
  await page.evaluate(() => {
    const log = { order: [] as string[], loudest: 0, steps: 0 };
    Object.assign(window, { log });
    const look = (): void => {
      requestAnimationFrame(look);
      const now = window.ironveil?.state();
      if (!now || now.menu) return;
      const { launch, cutscene, sound, tick } = now;
      const has = launch ? 'launch' : cutscene.playing ? 'landing' : `play from ${tick > 0}`;
      if (log.order.at(-1) !== has) log.order.push(has);
      if (tick > 0) return;
      log.loudest = Math.max(log.loudest, sound.legs.rush, sound.legs.tracks);
      log.steps = sound.steps;
    };
    look();
  });
  await begin(page);
  await untilArmed(page);
  expect((await state(page)).sound.context).toBe('running');
  // Held down from the launch right into the run: one press ends one of them.
  await page.keyboard.down('Space');
  await expect.poll(() => launch(page)).toBeNull();
  await playing(page, 'burn');
  await page.waitForTimeout(500);
  expect((await state(page)).cutscene).toMatchObject({ playing: 'burn', skipped: 0 });
  await page.keyboard.down('KeyD');
  await playing(page, null);
  const { player, cutscene } = await waitSteps(page, 15);
  expect(cutscene).toMatchObject({ played: 1, skipped: 1 });
  expect(player.dashCharge).toBe(1);
  const log = await page.evaluate(
    () => (window as unknown as { log: { order: string[]; loudest: number; steps: number } }).log,
  );
  // Nothing of the run is seen between them, nor heard before it begins.
  expect(log.order.filter((has) => !has.startsWith('play'))).toEqual(['launch', 'landing']);
  expect(log.order.indexOf('landing')).toBe(log.order.indexOf('launch') + 1);
  expect(log).toMatchObject({ loudest: 0, steps: 0 });
  await expect.poll(async () => (await state(page)).sound.legs.rush).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});
