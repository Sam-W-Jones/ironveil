import type { Page } from 'playwright/test';
import parts from '../../src/data/parts.json' with { type: 'json' };
import type { BulletState } from '../../src/game/testHook';
import { tuning } from './game';

/** Shared by the Veil tests: what a part adds, a frame-by-frame log, and reading pixels. */

/** The exposure a part adds, from parts.json; none for an empty slot. */
export const exposureOf = (id: string | null): number =>
  (parts.find((part) => part.id === id) as { exposure?: number } | undefined)?.exposure ?? 0;

/** One part of parts.json, or an error. */
export function dataOf<T extends object>(id: string): T {
  const part = parts.find((each) => each.id === id);
  if (!part) throw new Error(`no ${id} part`);
  return part as unknown as T;
}

/** What the log keeps of each new simulation step it sees. */
export interface Frame {
  readonly tick: number;
  readonly x: number;
  readonly y: number;
  readonly pips: number;
  readonly lastLost: string | null;
  readonly vulnerable: boolean;
  readonly overheated: boolean;
  readonly heat: number;
  readonly echoes: number;
  readonly phantoms: number;
  readonly pace: number;
  readonly enemy: number;
  readonly mine: readonly BulletState[];
  readonly theirs: readonly BulletState[];
  readonly active: boolean | null;
  readonly charge: number | null;
}

/**
 * Starts writing down every step the page draws, and returns what is needed
 * to stop and read it. A poll sees the game every few frames at best, and a
 * bullet or a lock can be over before it does.
 */
export async function record(page: Page) {
  const handle = await page.evaluateHandle(() => {
    const seen = { done: false, last: -1, log: [] as Frame[] };
    const look = (): void => {
      const now = window.ironveil?.state();
      if (now && now.tick !== seen.last) {
        seen.last = now.tick;
        seen.log.push({
          tick: now.tick,
          x: now.player.x,
          y: now.player.y,
          pips: now.player.pips,
          lastLost: now.player.lastLost,
          vulnerable: !now.player.invulnerable && !now.invulnerableToggle,
          overheated: now.weapon.overheated,
          heat: now.weapon.heat,
          echoes: now.echoes,
          phantoms: now.bullets.phantoms,
          pace: now.bullets.pace,
          enemy: now.bullets.enemy,
          mine: now.bullets.firstPlayer,
          theirs: now.bullets.firstEnemy,
          active: now.ability?.active ?? null,
          charge: now.ability?.charge ?? null,
        });
      }
      if (!seen.done) requestAnimationFrame(look);
    };
    look();
    return seen;
  });
  return {
    /** The log so far, which keeps growing until this is called. */
    read: (): Promise<Frame[]> => handle.evaluate((seen) => [...seen.log]),
    stop: (): Promise<Frame[]> =>
      handle.evaluate((seen) => {
        seen.done = true;
        return seen.log;
      }),
  };
}

/** How far a bullet's last step passed from a point: the nearest the step came, in pixels. */
export function passedBy(bullet: BulletState, at: { x: number; y: number }): number {
  const dx = bullet.x - bullet.prevX;
  const dy = bullet.y - bullet.prevY;
  const length = dx * dx + dy * dy;
  const share =
    length === 0
      ? 0
      : Math.min(
          1,
          Math.max(0, ((at.x - bullet.prevX) * dx + (at.y - bullet.prevY) * dy) / length),
        );
  return Math.hypot(bullet.prevX + dx * share - at.x, bullet.prevY + dy * share - at.y);
}

/** A picture of the page, for reading pixels: the game's view at its size on the page. */
async function viewShot(page: Page): Promise<string> {
  const box = await page.locator('#game canvas').boundingBox();
  if (!box) throw new Error('no canvas');
  return (await page.screenshot({ clip: box })).toString('base64');
}

/**
 * The colours at several points of the game's view (960 by 540 in game
 * pixels) from one screenshot. Hold the game still first.
 */
export async function pixelsAt(page: Page, points: readonly { x: number; y: number }[]) {
  const png = await viewShot(page);
  const { width, height } = tuning.view;
  const outside = points.find(({ x, y }) => !(x >= 0 && x <= width && y >= 0 && y <= height));
  if (outside) throw new Error(`(${outside.x}, ${outside.y}) lies outside the view`);
  return page.evaluate(
    async ({ png, points, width, height }) => {
      const image = new Image();
      image.src = `data:image/png;base64,${png}`;
      await image.decode();
      const canvas = new OffscreenCanvas(image.width, image.height);
      const context = canvas.getContext('2d')!;
      context.drawImage(image, 0, 0);
      return points.map(({ x, y }) => {
        const px = Math.min(image.width - 1, Math.max(0, Math.round((x * image.width) / width)));
        const py = Math.min(image.height - 1, Math.max(0, Math.round((y * image.height) / height)));
        return Array.from(context.getImageData(px, py, 1, 1).data.slice(0, 3));
      });
    },
    { png, points, width, height },
  );
}

/** The mean colour of the middle of the game's view, as [r, g, b]. Hold the game still first. */
export async function middleColour(page: Page): Promise<number[]> {
  const png = await viewShot(page);
  return page.evaluate(async (png) => {
    const image = new Image();
    image.src = `data:image/png;base64,${png}`;
    await image.decode();
    const canvas = new OffscreenCanvas(image.width, image.height);
    const context = canvas.getContext('2d')!;
    context.drawImage(image, 0, 0);
    const x = Math.floor(image.width * 0.3);
    const y = Math.floor(image.height * 0.3);
    const { data } = context.getImageData(
      x,
      y,
      Math.floor(image.width * 0.4),
      Math.floor(image.height * 0.4),
    );
    const sum = [0, 0, 0];
    for (let i = 0; i < data.length; i += 4) for (let c = 0; c < 3; c++) sum[c]! += data[i + c]!;
    return sum.map((total) => total / (data.length / 4));
  }, png);
}

/** A spot, or the corners of a room's floor. */
interface Spot {
  readonly x: number;
  readonly y: number;
}
interface Block {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** Whether a circle of `radius` at a spot is on the floor, clear of every block. */
function free(at: Spot, radius: number, cover: readonly Block[], room: Room): boolean {
  const edge = room.wallThickness + radius;
  if (at.x < edge || at.y < edge || at.x > room.width - edge || at.y > room.height - edge) {
    return false;
  }
  return cover.every(
    (b) =>
      at.x < b.x - radius ||
      at.x > b.x + b.w + radius ||
      at.y < b.y - radius ||
      at.y > b.y + b.h + radius,
  );
}

/** Whether a body can walk straight between two spots, looking every few pixels. */
function walkable(
  from: Spot,
  to: Spot,
  radius: number,
  cover: readonly Block[],
  room: Room,
): boolean {
  const steps = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / 4);
  for (let i = 0; i <= steps; i++) {
    const at = {
      x: from.x + ((to.x - from.x) * i) / steps,
      y: from.y + ((to.y - from.y) * i) / steps,
    };
    if (!free(at, radius, cover, room)) return false;
  }
  return true;
}

export interface Room {
  readonly width: number;
  readonly height: number;
  readonly wallThickness: number;
}

/**
 * Where to stand so that a block of cover lies between you and a shooter,
 * and how to walk there from where you are: one or two waypoints. The spot
 * is on the line from the shooter through the block's middle, `body` plus
 * some way past its far face, and no more than `most` from the shooter.
 * Null when the room has none.
 */
export function hideout(
  shooter: Spot,
  from: Spot,
  cover: readonly Block[],
  room: Room,
  body: number,
  most: number,
): Spot[] | null {
  // A walk stops up to 8 px off its mark: see walkTo.
  const margin = body + 8;
  for (const block of cover) {
    const middle = { x: block.x + block.w / 2, y: block.y + block.h / 2 };
    const length = Math.hypot(middle.x - shooter.x, middle.y - shooter.y);
    const ux = (middle.x - shooter.x) / length;
    const uy = (middle.y - shooter.y) / length;
    const half = Math.min(
      block.w / 2 / Math.max(Math.abs(ux), 1e-9),
      block.h / 2 / Math.max(Math.abs(uy), 1e-9),
    );
    for (const past of [45, 70, 100]) {
      const to = {
        x: middle.x + ux * (half + body + past),
        y: middle.y + uy * (half + body + past),
      };
      if (!free(to, margin, cover, room) || Math.hypot(to.x - shooter.x, to.y - shooter.y) > most)
        continue;
      if (walkable(from, to, margin, cover, room)) return [to];
      for (let x = 100; x < room.width; x += 60) {
        for (let y = 100; y < room.height; y += 60) {
          const via = { x, y };
          if (walkable(from, via, margin, cover, room) && walkable(via, to, margin, cover, room)) {
            return [via, to];
          }
        }
      }
    }
  }
  return null;
}
