import { expect, type Page } from 'playwright/test';
import type { RunState } from '../../src/game/testHook';
import { state } from './game';

/** Shared by the browser tests of a run: where it is, and walking about in it. */

export async function runState(page: Page): Promise<RunState> {
  const { run } = await state(page);
  if (!run) throw new Error('this is the sandbox, not a run');
  return run;
}

/** Waits until the run is as `check` wants it. */
export async function untilRun(
  page: Page,
  what: string,
  check: (run: RunState) => boolean,
  timeout = 20_000,
): Promise<RunState> {
  await expect.poll(async () => check(await runState(page)), { message: what, timeout }).toBe(true);
  return runState(page);
}

/**
 * Walks in a straight line to a point in the room, holding the movement keys
 * as a player would, and stops within `near` pixels of it, or when the room
 * is left. It steers each frame, so a slow machine does not overshoot.
 */
export async function walkTo(page: Page, to: { x: number; y: number }, near = 12): Promise<void> {
  await page.evaluate(
    ({ to, near }) =>
      new Promise<void>((resolve) => {
        const held = new Set<string>();
        const hold = (code: string, on: boolean): void => {
          if (held.has(code) === on) return;
          if (on) held.add(code);
          else held.delete(code);
          window.dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code }));
        };
        const began = window.ironveil?.state()?.run?.roomId;
        const steer = (): void => {
          const now = window.ironveil?.state();
          const dx = to.x - (now?.player.x ?? to.x);
          const dy = to.y - (now?.player.y ?? to.y);
          const left = now?.run?.roomId !== began || now?.run?.moving;
          const there = left || (Math.abs(dx) <= near && Math.abs(dy) <= near);
          hold('KeyD', !there && dx > near);
          hold('KeyA', !there && dx < -near);
          hold('KeyS', !there && dy > near);
          hold('KeyW', !there && dy < -near);
          if (there) resolve();
          else requestAnimationFrame(steer);
        };
        steer();
      }),
    { to, near },
  );
}

/** Goes straight to a room of a kind, by the debug panel's picker. */
export async function goTo(page: Page, sector: number, kind: string): Promise<RunState> {
  await page.getByLabel('Go to room').selectOption(`${sector} ${kind}`);
  return untilRun(page, `in the ${kind} room`, (run) => run.sector === sector && run.kind === kind);
}
