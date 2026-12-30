import { expect, test, type Page } from 'playwright/test';
import encounters from '../../src/data/encounters.json' with { type: 'json' };
import enemies from '../../src/data/enemies.json' with { type: 'json' };
import sectors from '../../src/data/sectors.json' with { type: 'json' };
import type { TestState } from '../../src/game/testHook';
import { poll } from './foes';
import {
  freeze,
  hudPixel,
  nearer,
  open,
  openContent,
  quietRoom,
  rgb,
  start,
  state,
  tuning,
  unfreeze,
  waitSteps,
} from './game';
import { goTo, untilRun } from './run';

/** Elites, the arrows at the edge of the view, and every kind of enemy, through the real page. */

interface Encounter {
  id: string;
  kinds: string[];
  sectors: string[];
  waves: {
    enemies: { enemyId: string; or?: string[]; count: number; upTo?: number; elite?: string }[];
  }[];
}
const ENCOUNTERS = encounters as Encounter[];
const baseHealth = (id: string): number => enemies.find((def) => def.id === id)!.health;

/** Goes to a room if the sector has one of that kind, and says whether it did. */
async function reach(page: Page, sector: number, kind: string): Promise<boolean> {
  await page.getByLabel('Go to room').selectOption(`${sector} ${kind}`);
  try {
    await untilRun(
      page,
      `in the ${kind} room`,
      (run) => run.sector === sector && run.kind === kind,
      4000,
    );
    return true;
  } catch {
    return false;
  }
}

/** Waits until a fight has begun and every enemy of its first wave has come and warmed up. */
async function firstWaveIn(page: Page): Promise<TestState> {
  await untilRun(page, 'the fight begins', (run) => run.phase === 'fighting', 30_000);
  await poll(async () => {
    const now = await state(page);
    return now.enemies.length > 0 && now.enemies.every((enemy) => enemy.active);
  }).toBe(true);
  // A moment more, for any that were still finding a place.
  return waitSteps(page, 20);
}

test('an elite room holds elites, which are the ones its encounter says', async ({ page }) => {
  test.slow();
  // A room with an elite is only there some of the time, so look through the seeds for one.
  let seed = 0;
  const errors: string[] = [];
  for (;;) {
    seed += 1;
    if (seed > 12) throw new Error('no seed up to 12 has an elite room in the first sector');
    errors.push(...(await open(page, `seed=${seed}&debug=1&quality=low`)));
    if (await reach(page, 0, 'elite')) break;
  }
  await page.getByRole('checkbox', { name: 'invulnerable' }).check();
  // Every trait now means more health, so that an elite shows in the state: its health is
  // three times its type's, whichever trait it was dealt.
  await openContent(page, 'elites.json');
  for (const trait of ['plated', 'overcharged', 'swift', 'volatile']) {
    await page.getByLabel(`${trait}.healthScale`, { exact: true }).fill('3');
  }
  const now = await firstWaveIn(page);

  // The encounter whose first wave is just what is here.
  const here = new Map<string, number>();
  for (const { id } of now.enemies) here.set(id, (here.get(id) ?? 0) + 1);
  const sector = sectors[0]!.id;
  const match = ENCOUNTERS.filter(
    (each) =>
      each.kinds.includes('elite') &&
      each.sectors.includes(sector) &&
      // A wave names a range of counts and may leave its kind open.
      each.waves[0]!.enemies.every(({ enemyId, or = [], count, upTo = count }) =>
        [enemyId, ...or].some((id) => (here.get(id) ?? 0) >= count && (here.get(id) ?? 0) <= upTo),
      ) &&
      each.waves[0]!.enemies.length === here.size,
  );
  expect(match.map((each) => each.id)).toHaveLength(1);
  const wanted = new Map<string, number>();
  for (const { enemyId, count, elite } of match[0]!.waves[0]!.enemies) {
    if (elite !== undefined) wanted.set(enemyId, (wanted.get(enemyId) ?? 0) + count);
  }
  expect(wanted.size).toBeGreaterThan(0);

  // Those it names have a trait's health, and the others the plain health of their type.
  for (const [id, count] of here) {
    const plain = baseHealth(id);
    const elites = now.enemies.filter((enemy) => enemy.id === id && enemy.health === 3 * plain);
    const others = now.enemies.filter((enemy) => enemy.id === id && enemy.health === plain);
    expect(elites, `elite ${id}`).toHaveLength(wanted.get(id) ?? 0);
    expect(others, `plain ${id}`).toHaveLength(count - (wanted.get(id) ?? 0));
  }
  expect(errors).toEqual([]);
});

test('an enemy out of the view has an arrow at the edge, pointing at it', async ({ page }) => {
  const errors = await start(page, '&debug=1&quality=low');
  await quietRoom(page);
  await page.getByRole('checkbox', { name: 'invulnerable' }).check();
  await page.getByLabel('camera.lean', { exact: true }).fill('0');
  // Far from you, and standing still, so that it stays out of the view.
  await page.getByLabel('enemies.spawnDistance').fill('700');
  await openContent(page, 'enemies.json');
  await page.getByLabel('husk.moveSpeed').fill('0');
  // The arrow strong and large, so that one pixel in it is plainly its colour.
  const fade = 2000;
  const size = 20;
  await page.getByLabel('runHud.edgeFade', { exact: true }).fill(String(fade));
  await page.getByLabel('runHud.edgeSize', { exact: true }).fill(String(size));
  const { edgeInset, edgeColor } = tuning.runHud;

  /** Where the arrow for an enemy should be, from the view and the tuning, or null when it is in view. */
  const arrowFor = (now: TestState, enemy: TestState['enemies'][number]) => {
    const { scrollX, scrollY, width, height, zoom } = now.camera;
    const dx = (enemy.x - (scrollX + width / 2)) * zoom;
    const dy = (enemy.y - (scrollY + height / 2)) * zoom;
    const outX = Math.abs(dx) - width / 2 - enemy.radius * zoom;
    const outY = Math.abs(dy) - height / 2 - enemy.radius * zoom;
    if (outX <= 0 && outY <= 0) return null;
    const reach = Math.min(
      (width / 2 - edgeInset) / Math.abs(dx),
      (height / 2 - edgeInset) / Math.abs(dy),
    );
    return {
      x: width / 2 + dx * reach,
      y: height / 2 + dy * reach,
      angle: Math.atan2(dy, dx),
      strength: Math.max(0.25, 1 - Math.max(outX, outY) / fade),
    };
  };

  // Enemies come one at a time until one is outside the view.
  let outside: { now: TestState; index: number } | null = null;
  for (let spawned = 0; spawned < 8 && !outside; spawned++) {
    await page.getByRole('button', { name: 'Spawn enemy' }).click();
    const now = await waitSteps(page, 4);
    const index = now.enemies.findIndex((enemy) => arrowFor(now, enemy) !== null);
    if (index >= 0) outside = { now, index };
  }
  if (!outside) throw new Error('every enemy that came was in view');

  await freeze(page);
  const now = await state(page);
  const enemy = now.enemies[outside.index]!;
  const arrow = arrowFor(now, enemy)!;
  // The arrow is a triangle, whose middle is at its mark; beside it, in toward
  // the view, nothing is drawn but the room.
  const centre = await hudPixel(page, arrow.x, arrow.y);
  const inward = 3 * size;
  const bare = await hudPixel(
    page,
    arrow.x - Math.cos(arrow.angle) * inward,
    arrow.y - Math.sin(arrow.angle) * inward,
  );
  expect(arrow.strength).toBeGreaterThan(0.7);
  expect(nearer(centre, rgb(edgeColor), bare), `pixel at the arrow ${JSON.stringify(arrow)}`).toBe(
    true,
  );
  // Its mark lies on the border of the view, as far in as the inset.
  const { width, height } = now.camera;
  const along = Math.max(
    Math.abs(arrow.x - width / 2) / (width / 2 - edgeInset),
    Math.abs(arrow.y - height / 2) / (height / 2 - edgeInset),
  );
  expect(along).toBeCloseTo(1, 6);
  await unfreeze(page);
  expect(errors).toEqual([]);
});

/** The enemy types a sector's fights open with: the first wave of each of their encounters. */
function firstWaveKinds(index: number): Set<string> {
  const kinds = new Set<string>();
  for (const id of sectors[index]!.encounters.fight) {
    const found = ENCOUNTERS.find((each) => each.id === id)!;
    for (const { enemyId, or = [] } of found.waves[0]!.enemies) {
      for (const id of [enemyId, ...or]) kinds.add(id);
    }
  }
  return kinds;
}

// Each sector brings in some kinds the ones before it did not. A run's fight
// rooms are chosen by its seed, so look through the seeds, and in each through
// the rooms, easy ones and hard ones.
for (const [index, sector] of sectors.entries()) {
  const earlier = new Set(sectors.slice(0, index).flatMap((_, i) => [...firstWaveKinds(i)]));
  const fresh = [...firstWaveKinds(index)].filter((id) => !earlier.has(id));

  test(`each enemy new to ${sector.name} plays for three seconds without errors: ${fresh.join(', ')}`, async ({
    page,
  }) => {
    test.setTimeout(300_000);
    const played = new Set<string>();
    const errors: string[] = [];
    for (let room = 0; room < 24 && played.size < fresh.length; room++) {
      const nth = room % sector.fights;
      if (nth === 0) {
        const seed = 1 + room / sector.fights;
        errors.push(...(await open(page, `seed=${seed}&debug=1&quality=low`)));
        await page.getByRole('checkbox', { name: 'invulnerable' }).check();
      }
      await goTo(page, index, nth === 0 ? 'fight' : `fight ${nth + 1}`);
      const now = await firstWaveIn(page);
      const here = fresh.filter((id) => now.enemies.some((enemy) => enemy.id === id));
      if (here.every((id) => played.has(id))) continue;
      // Three seconds of the room as the game plays it: they warm up, move and fire.
      const later = await waitSteps(page, 180);
      for (const id of here) {
        expect(
          later.enemies.some((enemy) => enemy.id === id) || later.run!.phase !== 'fighting',
          `${id} still there or the fight won`,
        ).toBe(true);
        played.add(id);
      }
    }
    expect([...played].sort()).toEqual([...fresh].sort());
    expect(errors).toEqual([]);
  });
}
