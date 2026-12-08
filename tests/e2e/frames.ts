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

/** How long to time frames for. */
export interface Timing {
  /** At least this long. */
  readonly ms: number;
  /** Then on, a little at a time, until this many frames are timed... */
  readonly minFrames?: number;
  /** ...or this long has passed in all. */
  readonly maxMs?: number;
}

/** Frames timed since `before` frames had been. */
const framesSince = (page: Page, before: number): Promise<number> =>
  page.evaluate((before) => {
    if (!window.ironveil) throw new Error('no test hook');
    return window.ironveil.frames(0).total - before;
  }, before);

/**
 * Lets the game run, as `timing` says, then returns the times of the frames
 * it drew meanwhile, oldest first. Past `ms`, it looks in on the game twice a
 * second. That happens between frames, so it never adds to the game's work,
 * though it may delay a frame a little.
 */
export async function timeFrames(
  page: Page,
  { ms, minFrames = 0, maxMs = ms }: Timing,
): Promise<Pick<FrameLog, 'work' | 'gap'>> {
  const before = await framesSince(page, 0);
  const started = Date.now();
  await page.waitForTimeout(ms);
  while ((await framesSince(page, before)) < minFrames && Date.now() - started < maxMs) {
    await page.waitForTimeout(500);
  }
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

/** Text made safe for a GitHub workflow command; `inTitle` for one of its properties. */
const forGitHub = (text: string, inTitle = false): string => {
  const safe = text.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
  return inTitle ? safe.replace(/:/g, '%3A').replace(/,/g, '%2C') : safe;
};

/**
 * Saves a check's numbers with the test report, and prints them. Times are
 * rounded to 0.01 ms. Returns them as one line, for the checks' failure
 * messages.
 *
 * On GitHub, the run's log needs a sign-in to read, but its annotations do
 * not. So there it prints them as a notice too, which GitHub turns into an
 * annotation, and failures show them in their messages. The notice goes out
 * with the line, in one piece, so it starts a line of the log, as GitHub needs.
 */
export async function report(
  testInfo: TestInfo,
  name: string,
  numbers: Record<string, string | number>,
): Promise<string> {
  const rounded = Object.fromEntries(
    Object.entries(numbers).map(([key, value]) => [
      key,
      typeof value === 'number' ? Math.round(value * 100) / 100 : value,
    ]),
  );
  const line = Object.entries(rounded)
    .map(([key, value]) => `${key} ${value}`)
    .join(', ');
  const text = `${name}: ${line}`;
  const notice = `::notice title=${forGitHub(name, true)}::${forGitHub(text)}`;
  console.log(onGitHub ? `${text}\n${notice}` : text);
  testInfo.annotations.push({ type: name, description: line });
  await testInfo.attach(name, {
    body: JSON.stringify(rounded, null, 2),
    contentType: 'application/json',
  });
  return text;
}
