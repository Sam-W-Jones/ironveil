import { expect, test, type Page } from 'playwright/test';
import {
  colourAt,
  freeze,
  near,
  quietRoom,
  rgb,
  start,
  state,
  toPage,
  tuning,
  unfreeze,
} from './game';

/**
 * The picture is two canvases: three.js draws the room, the mechs and the
 * effects, and Phaser draws the bullets, the hitbox and the HUD over it. These
 * checks are for how the two fit together.
 */

type Screenshot = Awaited<ReturnType<Page['screenshot']>>;

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Where the 3D canvas and Phaser's lie on the page. */
async function canvasBoxes(page: Page): Promise<{ stage: Box | null; game: Box | null }> {
  return {
    stage: await page.locator('#stage canvas').boundingBox(),
    game: await page.locator('#game canvas').boundingBox(),
  };
}

/** Whether the two canvases cover the same rectangle, give or take a pixel. */
async function coverSameRectangle(page: Page): Promise<boolean> {
  const { stage, game } = await canvasBoxes(page);
  if (!stage || !game) return false;
  const off = (a: number, b: number) => Math.abs(a - b) <= 1;
  return (
    game.width > 0 &&
    off(stage.x, game.x) &&
    off(stage.y, game.y) &&
    off(stage.width, game.width) &&
    off(stage.height, game.height)
  );
}

/** Waits for the two canvases to agree, then checks the page's top layer is Phaser's, which takes the pointer. */
async function expectFitted(page: Page): Promise<Box> {
  await expect.poll(() => coverSameRectangle(page), { timeout: 15_000 }).toBe(true);
  const { game, stage } = await canvasBoxes(page);
  const top = await page.evaluate(
    ({ x, y }) => document.elementFromPoint(x, y)?.closest('#stage, #game, #bay')?.id,
    { x: game!.x + game!.width / 2, y: game!.y + game!.height / 2 },
  );
  expect(top).toBe('game');
  // The view's shape is kept, whatever the window's.
  expect(game!.width / game!.height).toBeCloseTo(tuning.view.width / tuning.view.height, 1);
  expect(stage!.width / stage!.height).toBeCloseTo(tuning.view.width / tuning.view.height, 1);
  return game!;
}

test('the 3D canvas and the game canvas cover the same rectangle, panel open or not, in any window', async ({
  page,
}) => {
  const errors = await start(page);
  const size = page.viewportSize();
  if (!size) throw new Error('no viewport');
  const wide = await expectFitted(page);
  expect(wide.width).toBeGreaterThan(size.width * 0.9);

  // The debug panel takes a column, and the canvases give it room together.
  await page.keyboard.press('Backquote');
  await expect(page.locator('#debug-panel')).toBeVisible();
  const narrowed = await expectFitted(page);
  expect(narrowed.width).toBeLessThan(wide.width);
  await page.keyboard.press('Backquote');
  await expect(page.locator('#debug-panel')).toBeHidden();
  await expectFitted(page);

  // A tall, narrow window leaves bands above and below, and they still agree.
  await page.setViewportSize({ width: 480, height: 900 });
  const tall = await expectFitted(page);
  expect(tall.width).toBeLessThanOrEqual(480);
  expect(tall.height).toBeLessThan(400);
  // The same, with the panel open: it is wider than the window then, so the
  // canvases shrink to nothing together, and come back when the panel closes.
  await page.keyboard.press('Backquote');
  await expect(page.locator('#debug-panel')).toBeVisible();
  await expect.poll(() => canvasBoxes(page).then(({ game }) => game?.width ?? 0)).toBeLessThan(200);
  await expectSameOrNothing(page);
  await page.keyboard.press('Backquote');
  await expectFitted(page);

  // And back to a wide window with the panel open.
  await page.setViewportSize({ width: 1000, height: 400 });
  await page.keyboard.press('Backquote');
  await expectFitted(page);
  expect(errors).toEqual([]);
});

/** Both canvases are as small as each other: the panel may leave the game almost no room. */
async function expectSameOrNothing(page: Page): Promise<void> {
  await expect
    .poll(async () => {
      const { stage, game } = await canvasBoxes(page);
      if (!stage || !game) return false;
      return Math.abs(stage.width - game.width) <= 1 && Math.abs(stage.height - game.height) <= 1;
    })
    .toBe(true);
}

test('the fight is drawn with the mech where the simulation has it, and the 3D picture is not empty', async ({
  page,
}) => {
  const errors = await start(page, '&debug=1');
  await quietRoom(page);

  const mech = async () => {
    const { picture, player } = await state(page);
    return { drawn: picture.fight.mech, player };
  };

  // The stage draws the mech at the player's place.
  const start0 = await mech();
  expect(start0.drawn.visible).toBe(true);
  expect(
    Math.hypot(start0.drawn.x - start0.player.x, start0.drawn.y - start0.player.y),
  ).toBeLessThan(1);

  // Seen from outside: with the game's layer hidden, so that only the 3D
  // picture is left, there is a lot in the room that is not black...
  await freeze(page);
  const hide = await page.addStyleTag({ content: '#game { visibility: hidden !important; }' });
  const seen = await analyse(page, await page.locator('#stage canvas').screenshot());
  expect(seen.dark, 'pixels that are not black').toBeGreaterThan(seen.total * 0.5);
  expect(seen.bright, 'pixels as bright as a mech or cover').toBeGreaterThan(100);

  // ...and the bright ones round the mech's place are the mech.
  const { player } = await mech();
  const at = await toPage(page, player.x, player.y);
  const around = await brightAround(page, at);
  expect(around.bright, 'bright pixels in the window on the mech').toBeGreaterThan(60);
  expect(Math.hypot(around.x - at.x, around.y - at.y)).toBeLessThan(30);
  // A window of the same size in open floor, well to the left of it, has none.
  const floor = await brightAround(page, { x: at.x - 150, y: at.y + 30 });
  expect(floor.bright, 'bright pixels in open floor').toBeLessThan(around.bright / 4);
  await hide.evaluate((style: HTMLStyleElement) => style.remove());
  await unfreeze(page);

  // It follows the player as it walks.
  await page.keyboard.down('KeyD');
  await expect.poll(async () => (await state(page)).player.x).toBeGreaterThan(player.x + 60);
  await page.keyboard.up('KeyD');
  const stopped = (await state(page)).player.x;
  await expect
    .poll(async () => (await mech()).drawn.x, { timeout: 15_000 })
    .toBeCloseTo(stopped, 0);
  expect(errors).toEqual([]);
});

/** What a PNG holds: how many pixels, how many are not black, how many are bright, and where the bright ones' middle is. */
async function analyse(page: Page, png: Screenshot) {
  return page.evaluate(async (base64) => {
    const image = new Image();
    image.src = `data:image/png;base64,${base64}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('no 2D canvas');
    context.drawImage(image, 0, 0);
    const { data } = context.getImageData(0, 0, image.width, image.height);
    let dark = 0;
    let bright = 0;
    let sumX = 0;
    let sumY = 0;
    for (let i = 0; i < data.length; i += 4) {
      const most = Math.max(data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0);
      if (most > 8) dark += 1;
      if (most <= 110) continue;
      bright += 1;
      sumX += (i / 4) % image.width;
      sumY += Math.floor(i / 4 / image.width);
    }
    const x = bright ? sumX / bright : 0;
    const y = bright ? sumY / bright : 0;
    return { total: data.length / 4, dark, bright, x, y };
  }, png.toString('base64'));
}

/** The bright pixels of the page in a 100-pixel window on a point, and where their middle is on the page. */
async function brightAround(page: Page, at: { x: number; y: number }) {
  const clip = { x: Math.round(at.x - 50), y: Math.round(at.y - 50), width: 100, height: 100 };
  const found = await analyse(page, await page.screenshot({ clip }));
  return { bright: found.bright, x: clip.x + found.x, y: clip.y + found.y };
}

for (const quality of ['low', 'medium', 'high'] as const) {
  test(`?quality=${quality} starts without errors, draws, and keeps that quality`, async ({
    page,
  }) => {
    test.setTimeout(60_000);
    const errors = await start(page, `&quality=${quality}`);
    const first = await state(page);
    expect(first.picture.quality).toBe(quality);
    expect(first.picture.driver).not.toBe('');
    expect(first.renderer).toBe('WebGL');
    // It has drawn the fight: something was sent to the card.
    await expect
      .poll(async () => (await state(page)).picture.calls, { timeout: 15_000 })
      .toBeGreaterThan(0);
    const drawn = (await state(page)).picture;
    expect(drawn.triangles).toBeGreaterThan(0);
    expect(drawn.showing).toBe('fight');
    // A fixed quality never steps down, however slowly the frames come.
    await expect
      .poll(async () => (await state(page)).tick, { timeout: 30_000 })
      .toBeGreaterThan(first.tick + 60);
    expect((await state(page)).picture.quality).toBe(quality);
    expect(errors).toEqual([]);
  });
}

test('the hitbox is a white dot at the mech, over the 3D picture', async ({ page }) => {
  const errors = await start(page, '&debug=1');
  await quietRoom(page);
  await freeze(page);
  const { player, picture } = await state(page);
  // The mech is drawn at the player's place, and the dot is on the same spot.
  expect(Math.hypot(picture.fight.mech.x - player.x, picture.fight.mech.y - player.y)).toBeLessThan(
    1,
  );
  const white = rgb(tuning.hitbox.color);
  const centre = await toPage(page, player.x, player.y);
  expect(near(await colourAt(page, centre), white)).toBe(true);
  // Just inside its edge, in each direction, it is still white...
  const inside = tuning.player.hitboxRadius - 1.5;
  for (const [dx, dy] of [
    [inside, 0],
    [-inside, 0],
    [0, inside],
    [0, -inside],
  ] as const) {
    const colour = await colourAt(page, await toPage(page, player.x + dx, player.y + dy));
    expect(near(colour, white), `${dx},${dy}`).toBe(true);
  }
  // ...and past its outline it is the 3D picture again, not white.
  const out = tuning.player.hitboxRadius + tuning.hitbox.outlineWidth + 4;
  for (const [dx, dy] of [
    [out, 0],
    [-out, 0],
  ] as const) {
    const colour = await colourAt(page, await toPage(page, player.x + dx, player.y + dy));
    expect(near(colour, white), `${dx},${dy}`).toBe(false);
  }
  await unfreeze(page);
  expect(errors).toEqual([]);
});
