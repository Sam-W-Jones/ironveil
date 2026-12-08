import type { Page, TestInfo } from 'playwright/test';
import type { FrameLog } from '../../src/game/frameStats';

/**
 * Shared by the stress checks (decision 1 in docs/plans/phase-1.md): timing
 * frames, and saying what they found.
 */

/**
 * Whether the tests are running on GitHub's machines. The tests are built
 * without Node's types, so this reads Node's environment by hand.
 */
export const onGitHub =
  (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env
    .GITHUB_ACTIONS === 'true';

/** How many enemy bullets both checks keep flying. */
export const STRESS_BULLETS = 2000;

/**
 * Lets the game run for `ms` without disturbing it, then returns the times
 * of the frames it drew meanwhile, oldest first.
 */
export async function timeFrames(page: Page, ms: number): Promise<Pick<FrameLog, 'work' | 'gap'>> {
  const before = await page.evaluate(() => {
    if (!window.ironveil) throw new Error('no test hook');
    return window.ironveil.frames(0).total;
  });
  await page.waitForTimeout(ms);
  const { total, work, gap } = await page.evaluate((before) => {
    if (!window.ironveil) throw new Error('no test hook');
    return window.ironveil.frames(window.ironveil.frames(0).total - before);
  }, before);
  const count = total - before;
  if (work.length < count) {
    throw new Error(`${count} frames ran, but the game keeps only ${work.length} (debug.frameLog)`);
  }
  return { work, gap };
}

/**
 * What the browser draws WebGL with, as its graphics driver names it: a
 * graphics card, or a software renderer such as SwiftShader.
 */
export function graphicsName(page: Page): Promise<string> {
  return page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl');
    if (!gl) return 'no WebGL';
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return name;
  });
}

/** Whether a graphics driver's name is one of the software renderers browsers fall back on. */
export const isSoftware = (name: string): boolean =>
  /swiftshader|llvmpipe|softpipe|basic render|software/i.test(name);

/**
 * Saves a check's numbers with the test report, and prints them, so they
 * show in the run's log on GitHub too. Times are rounded to 0.01 ms.
 */
export async function report(
  testInfo: TestInfo,
  name: string,
  numbers: Record<string, string | number>,
): Promise<void> {
  const rounded = Object.fromEntries(
    Object.entries(numbers).map(([key, value]) => [
      key,
      typeof value === 'number' ? Math.round(value * 100) / 100 : value,
    ]),
  );
  const line = Object.entries(rounded)
    .map(([key, value]) => `${key} ${value}`)
    .join(', ');
  console.log(`${name}: ${line}`);
  testInfo.annotations.push({ type: name, description: line });
  await testInfo.attach(name, {
    body: JSON.stringify(rounded, null, 2),
    contentType: 'application/json',
  });
}
