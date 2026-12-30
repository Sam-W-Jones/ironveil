import { expect, test } from 'playwright/test';
import patterns from '../../src/data/patterns.json' with { type: 'json' };
import room from '../../src/data/room.json' with { type: 'json' };
import { fit, poll, tapKey } from './foes';
import {
  freeze,
  hudColour,
  near,
  rgb,
  start,
  state,
  thickBars,
  tuning,
  unfreeze,
  waitSteps,
} from './game';
import { dataOf, passedBy, pixelsAt, record } from './veil';

/** What the Veil parts do to the bullets in the air: stillness slows them, second sight draws their paths. */

test('a stillness slows enemy bullets for a while, and the ability bar empties', async ({
  page,
}) => {
  test.slow();
  const errors = await start(page, '&debug=1');
  await page.getByRole('checkbox', { name: 'invulnerable' }).check();
  await thickBars(page);
  await fit(page, { back: 'stillness' });
  const { slowShare, slowMs, easeMs } = dataOf<{
    slowShare: number;
    slowMs: number;
    easeMs: number;
  }>('stillness');
  const steps = (ms: number): number => Math.round((ms * 60) / 1000);
  const speeds = patterns.filter((p) => p.id.startsWith('husk-')).map((p) => p.speed);
  await poll(async () => (await state(page)).bullets.enemy).toBeGreaterThan(5);
  const before = await state(page);
  expect(before.bullets.pace).toBe(1);
  expect(before.ability).toMatchObject({ kind: 'stillness', charge: 1, active: false });
  await freeze(page);
  const lit = await hudColour(page, 'ABILITY', 0.5);
  await unfreeze(page);
  expect(near(lit, rgb(tuning.hud.trackColor))).toBe(false);

  const watch = await record(page);
  await tapKey(page, 'KeyQ');
  await poll(async () => (await state(page)).bullets.pace).toBeLessThan(1);
  // Like the aegis, the bar stays full while it works...
  await freeze(page);
  expect(near(await hudColour(page, 'ABILITY', 0.5), rgb(tuning.pulse.color))).toBe(true);
  await unfreeze(page);
  // ...and is empty once it has worn off, with the next use far off.
  await poll(async () => (await state(page)).ability?.active).toBe(false);
  await freeze(page);
  expect(near(await hudColour(page, 'ABILITY', 0.5), rgb(tuning.hud.trackColor))).toBe(true);
  await unfreeze(page);
  await poll(async () => (await state(page)).bullets.pace).toBe(1);
  await waitSteps(page, 20);
  const frames = await watch.stop();

  // While it works, bullets keep their slowShare; the ease back starts from it in the step after.
  const slow = frames.filter((frame) => frame.active);
  expect(slow.every((frame) => Math.abs(frame.pace - slowShare) < 1e-9)).toBe(true);
  const span = slow.at(-1)!.tick - slow[0]!.tick + 1;
  expect(Math.abs(span - steps(slowMs)), `slowed for ${span} steps`).toBeLessThanOrEqual(6);
  expect(frames.at(-1)!.active).toBe(false);
  expect(frames.at(-1)!.charge!).toBeLessThan(0.5);
  // Then it eases back, and is whole again within the time it takes.
  const eased = frames.filter((frame) => frame.pace > slowShare && frame.pace < 1);
  expect(eased.length).toBeGreaterThan(0);
  const back = frames.find((frame) => frame.tick > slow.at(-1)!.tick && frame.pace === 1)!;
  expect(back.tick - slow[0]!.tick).toBeLessThanOrEqual(steps(slowMs) + steps(easeMs) + 6);

  /** The most a bullet moved in the last step, in a stretch of frames: pixels a step. */
  const quickest = (list: typeof frames): number =>
    Math.max(
      ...list.flatMap((frame) => frame.theirs.map((b) => Math.hypot(b.x - b.prevX, b.y - b.prevY))),
    );
  // Bullets already in the air were slowed too: none moves faster than the quarter of the fastest.
  const during = slow.filter((frame) => frame.tick > slow[0]!.tick + 2);
  expect(quickest(during)).toBeLessThanOrEqual((Math.max(...speeds) / 60) * slowShare * 1.02);
  // Once it is over they move at full speed again.
  const after = frames.filter((frame) => frame.tick >= back.tick + 2);
  expect(quickest(after)).toBeGreaterThan((Math.min(...speeds) / 60) * 0.9);
  expect(errors).toEqual([]);
});

test('second sight draws the path of each bullet, and nothing without it', async ({ page }) => {
  test.slow();
  const errors = await start(page, '&stress=150&debug=1');
  await page.getByLabel('camera.lean', { exact: true }).fill('0');
  // A thick, solid line, so that a pixel on it has the scanner's colour whatever lies under.
  await page.getByLabel('sight.width', { exact: true }).fill('4');
  await page.getByLabel('sight.alpha', { exact: true }).fill('1');
  const { pathMs } = dataOf<{ pathMs: number }>('second-sight');

  // The line's lime, also where it is blended with what it crosses. The floor is grey.
  const isLine = ([, green, blue]: number[]): boolean => green! - blue! > 50;
  expect(isLine(rgb(tuning.scanner.color))).toBe(true);

  /** Looks at the half-way point of the path ahead of every bullet in view that has a clear, long path. */
  const look = async (): Promise<{ tried: number; drawn: number }> => {
    await freeze(page);
    const now = await state(page);
    const ahead = (pathMs * 60) / 1000;
    const { scrollX, scrollY } = now.camera;
    const floor = { left: 24, top: 24, right: room.width - 24, bottom: room.height - 24 };
    const marks = now.bullets.firstEnemy.flatMap((b) => {
      const vx = b.x - b.prevX;
      const vy = b.y - b.prevY;
      const end = { x: b.x + vx * ahead, y: b.y + vy * ahead };
      const mid = { x: b.x + (vx * ahead) / 2, y: b.y + (vy * ahead) / 2 };
      const crowded = now.bullets.firstEnemy.some(
        (o) => o !== b && Math.hypot(o.x - mid.x, o.y - mid.y) < 12,
      );
      const clear = [mid, end].every(
        (p) =>
          p.x > floor.left + 8 &&
          p.x < floor.right - 8 &&
          p.y > floor.top + 8 &&
          p.y < floor.bottom - 8 &&
          now.cover.every(
            (c) => p.x < c.x - 8 || p.x > c.x + c.w + 8 || p.y < c.y - 8 || p.y > c.y + c.h + 8,
          ),
      );
      const view = { x: mid.x - scrollX, y: mid.y - scrollY };
      const { width, height } = tuning.view;
      const shown = view.x > 4 && view.x < width - 4 && view.y > 4 && view.y < height - 4;
      const hud = view.x < 300 && view.y < 160;
      return Math.hypot(vx, vy) < 1.5 || crowded || !clear || !shown || hud || passedBy(b, mid) < 12
        ? []
        : [view];
    });
    const pixels = await pixelsAt(page, marks);
    await unfreeze(page);
    return { tried: marks.length, drawn: pixels.filter(isLine).length };
  };
  /** Looks again and again until it has seen enough paths to judge by. */
  const seen = async (): Promise<{ tried: number; drawn: number }> => {
    const all = { tried: 0, drawn: 0 };
    for (let looks = 0; all.tried < 25 && looks < 10; looks++) {
      const { tried, drawn } = await look();
      all.tried += tried;
      all.drawn += drawn;
      await waitSteps(page, 10);
    }
    expect(all.tried).toBeGreaterThanOrEqual(25);
    return all;
  };

  const plain = await seen();
  expect(plain.drawn).toBeLessThanOrEqual(plain.tried * 0.05);
  await fit(page, { head: 'second-sight' });
  const sighted = await seen();
  expect(sighted.drawn).toBeGreaterThanOrEqual(sighted.tried * 0.8);
  expect(errors).toEqual([]);
});
