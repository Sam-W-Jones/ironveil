import { expect, type Page } from 'playwright/test';
import type { EnemyState, TestState } from '../../src/game/testHook';
import { openContent, quietRoom, state, toPage } from './game';

/**
 * Shared by the browser tests of arms, backs, enemies and bosses: putting one
 * Husk where a test wants it, aiming at it, and watching what a frame misses.
 */

/** The poll the tests use for things that take a few seconds on a slow machine. */
export const poll = <T>(read: () => Promise<T>) =>
  expect.poll(read, { timeout: 20_000, intervals: [50] });

/** Sets the build's slots through the debug panel, and waits for the game to have them. */
export async function fit(
  page: Page,
  parts: Partial<Record<'core' | 'legs' | 'leftArm' | 'rightArm' | 'head' | 'back', string>>,
): Promise<void> {
  for (const [slot, id] of Object.entries(parts)) {
    await page.getByLabel(`build.${slot}`).selectOption(id);
  }
  await expect
    .poll(async () => {
      const { build } = await state(page);
      return Object.entries(parts).every(([slot, id]) => (build[slot as 'legs'] ?? '') === id);
    })
    .toBe(true);
}

/** The first enemy in the room, or an error. */
export async function theEnemy(page: Page): Promise<{ enemy: EnemyState; now: TestState }> {
  const now = await state(page);
  const [enemy] = now.enemies;
  if (!enemy) throw new Error('there is no enemy');
  return { enemy, now };
}

/** How far the first enemy is from the mech, centre to centre. */
export const gapTo = (now: TestState, enemy: EnemyState): number =>
  Math.hypot(enemy.x - now.player.x, enemy.y - now.player.y);

/**
 * Points the mouse so that the mech aims at a point in the room. A point off
 * the page cannot be reached by a mouse, so the pointer then goes as far
 * along the same line as the page allows: the aim is the line's direction.
 */
export async function aimAt(page: Page, at: { x: number; y: number }): Promise<void> {
  const { player } = await state(page);
  const from = await toPage(page, player.x, player.y);
  const to = await toPage(page, at.x, at.y);
  const box = await page.locator('#game canvas').boundingBox();
  if (!box) throw new Error('no canvas');
  const room = 4;
  const reach = (start: number, end: number, low: number, high: number): number => {
    if (end > high - room) return (high - room - start) / (end - start);
    if (end < low + room) return (start - low - room) / (start - end);
    return 1;
  };
  const share = Math.min(
    reach(from.x, to.x, box.x, box.x + box.width),
    reach(from.y, to.y, box.y, box.y + box.height),
  );
  await page.mouse.move(from.x + (to.x - from.x) * share, from.y + (to.y - from.y) * share);
}

/** Points the mouse at the first enemy, and says where it was. */
export async function aimAtEnemy(page: Page): Promise<EnemyState> {
  const { enemy } = await theEnemy(page);
  await aimAt(page, enemy);
  return enemy;
}

/** What `husk` needs for a test that wants it to stay put and last. */
export interface HuskKind {
  /** It stops this far off. Left out, it does not move at all. */
  readonly range?: number;
  /** Its health: high, so that a test can hit it for a long time. */
  readonly health?: number;
  /** Leaves you open to its bullets: otherwise the debug toggle keeps them off you. */
  readonly hurts?: boolean;
}

/**
 * Clears the room, then brings in one Husk that has warmed up. It is set by
 * the panel, as a person would: it walks to `range` and stops, or never
 * moves, and it has a lot of health. The mech cannot be hurt unless the
 * test asks for it.
 */
export async function oneHusk(
  page: Page,
  { range, health = 500, hurts = false }: HuskKind = {},
): Promise<void> {
  await quietRoom(page);
  const toggle = page.getByRole('checkbox', { name: 'invulnerable' });
  if (hurts) await toggle.uncheck();
  else await toggle.check();
  // The pointer is over the panel, so stop the view leaning toward it.
  await page.getByLabel('camera.lean', { exact: true }).fill('0');
  await openContent(page, 'enemies.json');
  await page.getByLabel('husk.health').fill(String(health));
  if (range === undefined) await page.getByLabel('husk.moveSpeed').fill('0');
  else await page.getByLabel('husk.move.range').fill(String(range));
  await page.getByRole('button', { name: 'Spawn enemy' }).click();
  await poll(async () => (await state(page)).enemies[0]?.active).toBe(true);
}

/** What a watcher saw between frames, which a poll could miss. */
export interface Peaks {
  /** The most heat. */
  heat: number;
  /** The fewest armour pips. */
  pips: number;
  /** The most of each side's bullets in the air. */
  enemyBullets: number;
  playerBullets: number;
  /** The fewest of the first enemy's health, or null while there is none. */
  health: number | null;
}

/**
 * Starts looking at every frame, and returns what is needed to stop and
 * read it. A poll sees the game every few frames at best, and a shield's
 * heat or a burst of bullets can be over before it does.
 */
export async function watchPeaks(page: Page) {
  const handle = await page.evaluateHandle(() => {
    const seen = {
      done: false,
      heat: 0,
      pips: Infinity,
      enemyBullets: 0,
      playerBullets: 0,
      health: null as number | null,
    };
    const look = (): void => {
      const now = window.ironveil?.state();
      if (now) {
        seen.heat = Math.max(seen.heat, now.weapon.heat);
        seen.pips = Math.min(seen.pips, now.player.pips);
        seen.enemyBullets = Math.max(seen.enemyBullets, now.bullets.enemy);
        seen.playerBullets = Math.max(seen.playerBullets, now.bullets.player);
        const health = now.enemies[0]?.health;
        if (health !== undefined) seen.health = Math.min(seen.health ?? health, health);
      }
      if (!seen.done) requestAnimationFrame(look);
    };
    look();
    return seen;
  });
  return {
    stop: (): Promise<Peaks> =>
      handle.evaluate((seen) => {
        seen.done = true;
        return {
          heat: seen.heat,
          pips: seen.pips,
          enemyBullets: seen.enemyBullets,
          playerBullets: seen.playerBullets,
          health: seen.health,
        };
      }),
  };
}

/** The angle from one direction to another, folded into -π to π. */
export const turnBetween = (from: number, to: number): number =>
  Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** Taps a key between two frames, as a quick press that no frame sees held. */
export const tapKey = (page: Page, code: string): Promise<TestState> =>
  page.evaluate((code) => {
    const before = window.ironveil?.state();
    if (!before) throw new Error('the game has not started');
    window.dispatchEvent(new KeyboardEvent('keydown', { code }));
    window.dispatchEvent(new KeyboardEvent('keyup', { code }));
    return before;
  }, code);
