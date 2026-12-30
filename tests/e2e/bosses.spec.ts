import { expect, test } from 'playwright/test';
import enemies from '../../src/data/enemies.json' with { type: 'json' };
import { bossBarY } from '../../src/game/hudLayout';
import { keepAimAt, poll } from './foes';
import {
  hudPixel,
  nearer,
  near,
  open,
  openContent,
  rgb,
  state,
  tuning,
  freeze,
  unfreeze,
} from './game';
import { goTo, runState, untilRun } from './run';

/** The six bosses (plan, Phases 4 and 10): each in its own room, with a bar, phases and a lift. */

/** Each boss's sector, and a seed that has that one of its sector's two at the end. */
const BOSSES = [
  [0, 'gatekeeper', 7],
  [0, 'drover', 8],
  [1, 'loom', 7],
  [1, 'turnstile', 6],
  [2, 'paragon', 9],
  [2, 'twain', 7],
] as const;

const defOf = (id: string) => {
  const def = enemies.find((each) => each.id === id) as
    { health: number; phases: { belowHealth: number }[] } | undefined;
  if (!def) throw new Error(`no ${id} enemy`);
  return def;
};

/** A boss's health, as small as the game allows a few hits to matter. */
const FEEBLE = 20;

for (const [sector, id, seed] of BOSSES) {
  test(`the ${id} is in its room with a notched bar, clears its bullets at a phase, and drops parts when it dies`, async ({
    page,
  }) => {
    test.slow();
    const errors = await open(page, `seed=${seed}&debug=1&quality=low`);
    await page.getByRole('checkbox', { name: 'invulnerable' }).check();
    // The bar tall, so that a pixel in the middle of it is never a blend.
    await page.getByLabel('runHud.bossHeight', { exact: true }).fill('8');
    const def = defOf(id);
    const room = await goTo(page, sector, 'boss');
    expect(room.lift, 'the lift is shut until the boss is dead').toBeNull();
    const { boss } = await untilRun(page, `the ${id} comes`, (run) => run.boss !== null);
    expect(boss).toEqual({ id, health: def.health });
    // Its bar fills as it wakes (the card names it meanwhile): wait for it to be whole.
    await expect
      .poll(async () => (await state(page)).enemies.some((e) => e.active && e.radius > 20), {
        message: `the ${id} wakes`,
      })
      .toBe(true);

    // Its health is a bar across the top, full, with a notch where each phase begins.
    const { runHud: look, view } = tuning;
    const left = view.width / 2 - look.bossWidth / 2;
    const top = bossBarY(tuning);
    const middle = top + look.bossHeight / 2;
    await freeze(page);
    for (const share of [0.05, 0.95]) {
      const colour = await hudPixel(page, left + look.bossWidth * share, middle);
      expect(near(colour, rgb(look.bossColor)), `bar at ${share}`).toBe(true);
    }
    expect(def.phases.length).toBeGreaterThan(1);
    for (const { belowHealth } of def.phases) {
      const x = left + look.bossWidth * belowHealth;
      // The notch is thin, so the best of three pixels across it is the one it covers most.
      const best = async (at: number): Promise<number[]> => {
        const pixels = await Promise.all(
          [-1, 0, 1].map((step) => hudPixel(page, at + step, top - 1.5)),
        );
        return pixels.reduce((a, b) => (nearer(a, rgb(look.hereColor), b) ? a : b));
      };
      const notch = await best(x);
      const bare = await best(x + 14);
      expect(nearer(notch, rgb(look.hereColor), bare), `notch at ${belowHealth}`).toBe(true);
    }
    await unfreeze(page);

    // Weaken it, and shoot it until the first phase is past.
    await openContent(page, 'enemies.json');
    await page.getByLabel(`${id}.health`, { exact: true }).fill(String(FEEBLE));
    // Not before it has fired, so that there is something to clear: the Drover charges first.
    await expect
      .poll(async () => (await state(page)).bullets.enemy, { timeout: 60_000 })
      .toBeGreaterThan(0);
    await page.locator('#game').click();
    await page.mouse.down();
    const watch = await page.evaluateHandle(() => {
      const seen = {
        done: false,
        frames: [] as { tick: number; health: number; bullets: number; x: number; y: number }[],
      };
      const look = (): void => {
        const now = window.ironveil?.state();
        const boss = now?.enemies.find((enemy) => enemy.active && enemy.radius > 20);
        if (now && boss) {
          seen.frames.push({
            tick: now.tick,
            health: boss.health,
            bullets: now.bullets.enemy,
            x: boss.x,
            y: boss.y,
          });
        }
        if (!seen.done) requestAnimationFrame(look);
      };
      look();
      return seen;
    });
    const first = def.phases[0]!.belowHealth;
    const letGo = await keepAimAt(page, id);
    const health = async () => (await runState(page)).boss?.health ?? FEEBLE;
    await poll(health).toBeLessThanOrEqual(FEEBLE * first + 1e-6);

    // The bullets it had in the air are gone the moment the phase turns, and it
    // stands still and fires none for a moment (the pause is 1 s).
    await poll(async () => (await state(page)).bullets.enemy).toBe(0);
    await page.mouse.up();
    const frames = await watch.evaluate((seen) => seen.frames);
    const turned = frames.find((frame) => frame.health <= FEEBLE * first + 1e-6);
    expect(turned, 'the phase turned').toBeDefined();
    expect(
      Math.max(
        ...frames.filter((frame) => frame.tick < turned!.tick).map((frame) => frame.bullets),
      ),
      'bullets in the air before the phase',
    ).toBeGreaterThan(0);
    const pause = frames.filter(
      (frame) => frame.tick >= turned!.tick + 5 && frame.tick <= turned!.tick + 40,
    );
    expect(pause.length).toBeGreaterThan(0);
    for (const frame of pause) {
      expect(frame.bullets, `bullets at ${frame.tick - turned!.tick} steps in`).toBe(0);
      expect(Math.hypot(frame.x - pause[0]!.x, frame.y - pause[0]!.y)).toBeLessThan(1);
    }
    await watch.evaluate((seen) => {
      seen.done = true;
    });

    // Shoot it dead: its parts lie on the floor and the lift opens.
    await page.mouse.down();
    const floorBefore = (await state(page)).salvage.length;
    // It falls first: once it is dead the fight is still unwon, with nothing in
    // the air and no parts yet, until its fall is over.
    const falling = await page.evaluateHandle((before) => {
      const seen = { done: false, frames: 0, bad: [] as string[] };
      const look = (): void => {
        const now = window.ironveil?.state();
        if (now?.run && now.run.boss === null && now.run.phase === 'fighting') {
          seen.frames += 1;
          if (now.bullets.enemy > 0) seen.bad.push('bullets in the air');
          if (now.salvage.length > before) seen.bad.push('parts before the fall was over');
          if (now.run.lift !== null) seen.bad.push('the lift before the fall was over');
        }
        if (!seen.done) requestAnimationFrame(look);
      };
      look();
      return seen;
    }, floorBefore);
    await poll(async () => (await runState(page)).phase).toBe('cleared');
    await letGo();
    await page.mouse.up();
    const fell = await falling.evaluate((seen) => {
      seen.done = true;
      return { frames: seen.frames, bad: seen.bad };
    });
    expect(fell.bad).toEqual([]);
    expect(fell.frames, 'frames in which it was dead and the fight not won').toBeGreaterThan(0);
    const won = await state(page);
    expect(won.run!.boss).toBeNull();
    expect(won.run!.lift).not.toBeNull();
    const dropped = won.salvage.slice(floorBefore);
    expect(dropped.length).toBeGreaterThanOrEqual(1);
    expect(dropped.length).toBeLessThanOrEqual(tuning.run.bossDrops);
    expect(new Set(dropped.map((part) => part.partId)).size).toBe(dropped.length);
    expect(errors).toEqual([]);
  });
}
