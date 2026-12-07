import { describe, expect, it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import type { Rect } from '../../src/data/schemas';
import { moveBody } from '../../src/sim/body';
import { MIN_BLOCK_SIZE } from '../../src/sim/limits';
import { createPlayer, NO_INPUT, type Player, type PlayerTuning } from '../../src/sim/player';
import { createRng, type Rng } from '../../src/sim/rng';
import { arena, FLOOR, fitsIn, move, run, settings, tuned } from './playerRoom';

/** The handover's starting values: a 14 px body moving at 220 px/s. */
const defaults = defaultTuning();

describe('cover', () => {
  const block = { x: 200, y: 100, w: 40, h: 40 };

  it('stops the body at its face', () => {
    const player = run(createPlayer({ x: 150, y: 120 }), move(1, 0), 60, arena([block]));
    expect(player.x).toBeCloseTo(200 - settings.player.bodyRadius);
    expect(player.y).toBe(120);
  });

  it('lets a diagonal slide along its face', () => {
    const player = run(createPlayer({ x: 185, y: 110 }), move(1, 1), 5, arena([block]));
    expect(player.x).toBeCloseTo(190);
    expect(player.y).toBeCloseTo(110 + (5 * settings.player.moveSpeed) / 60 / Math.SQRT2);
  });

  it('lets the body slip round a corner it only clips', () => {
    // Heading right, 2 px inside the block's top edge: the body is turned
    // up and over the corner instead of stopping dead.
    const player = run(createPlayer({ x: 150, y: 98 }), move(1, 0), 60, arena([block]));
    expect(player.x).toBeGreaterThan(240);
  });

  it('treats a flat face made of two touching blocks as one face', () => {
    // Pressed into the face just below the seam, the body stays level.
    const room = arena([
      { x: 200, y: 50, w: 16, h: 100 },
      { x: 200, y: 150, w: 16, h: 100 },
    ]);
    const player = run(createPlayer({ x: 150, y: 150.01 }), move(1, 0), 120, room, defaults);
    expect(player.x).toBeCloseTo(200 - defaults.player.bodyRadius);
    expect(player.y).toBe(150.01);
  });
});

describe('moves too long for one check', () => {
  const thin = { x: 200, y: 50, w: MIN_BLOCK_SIZE, h: 200 };

  it('go in passes, so one long move cannot jump a thin block', () => {
    const pos = { x: 190, y: 150 };
    moveBody(pos, 40, 0, 4, arena([thin]));
    expect(pos.x).toBeCloseTo(200 - 4);
  });

  // The fastest one-pass move for a small body, against blocks that touch a
  // wall or each other, where a centre pushed out of one would land in the next.
  const small = tuned({ moveSpeed: 480, bodyRadius: 4 });
  it.each<[string, Rect[], { x: number; y: number }, [number, number], { x: number; y: number }]>([
    [
      'a block flush with a wall',
      [{ x: 20, y: 150, w: 100, h: 100 }],
      { x: 24, y: 60 },
      [0, 1],
      { x: 24, y: 146 },
    ],
    [
      'two blocks touching',
      [
        { x: 100, y: 150, w: 100, h: 16 },
        { x: 200, y: 150, w: 100, h: 16 },
      ],
      { x: 198, y: 60 },
      [0, 1],
      { x: 198, y: 146 },
    ],
    [
      'a block 3 px from a wall',
      [{ x: 150, y: 23, w: 100, h: 40 }],
      { x: 100, y: 24 },
      [1, 0],
      { x: 146, y: 24 },
    ],
  ])('cannot carry a small fast body through %s', (_name, cover, start, [dx, dy], end) => {
    const room = arena(cover);
    const player = createPlayer(start);
    run(player, move(dx, dy), 120, room, small, () => {
      expect(fitsIn(room, player, small.player.bodyRadius)).toBe(true);
    });
    expect(player.x).toBeCloseTo(end.x);
    expect(player.y).toBeCloseTo(end.y);
  });
});

describe('gaps', () => {
  /**
   * Two 64 px deep blocks right across the room, with a gap of `width`
   * between them from x 164, so the gap is the only way past.
   */
  const pair = (width: number): Rect[] => [
    { x: 20, y: 150, w: 144, h: 64 },
    { x: 164 + width, y: 150, w: 380 - 164 - width, h: 64 },
  ];

  it('stop a body wider than the gap at its mouth, from any approach', () => {
    const room = arena(pair(26));
    for (let x = 140; x <= 214; x += 0.5) {
      for (const dx of [-1, -0.3, 0, 0.3, 1]) {
        const player = createPlayer({ x, y: 100 });
        run(player, move(dx, 1), 90, room, defaults, () => {
          expect(fitsIn(room, player, defaults.player.bodyRadius)).toBe(true);
          expect(player.y).toBeLessThan(150);
        });
      }
    }
  });

  it('let a body through a gap a little wider than itself', () => {
    const player = run(
      createPlayer({ x: 178.5, y: 100 }),
      move(0, 1),
      90,
      arena(pair(29)),
      defaults,
    );
    expect(player.y).toBeGreaterThan(150 + 64 + defaults.player.bodyRadius);
  });

  it('between a block and a wall stop a body wider than the gap', () => {
    const room = arena([{ x: 46, y: 150, w: 334, h: 16 }]);
    for (const dx of [-1, 0, 0.5]) {
      const player = createPlayer({ x: 40, y: 100 });
      run(player, move(dx, 1), 90, room, defaults, () => {
        expect(player.y).toBeLessThan(150);
      });
    }
  });
});

describe('debug panel edits', () => {
  it('push the body clear when a block is moved onto it', () => {
    const block = { x: 200, y: 100, w: 40, h: 40 };
    const player = run(createPlayer({ x: 205, y: 120 }), NO_INPUT, 1, arena([block]));
    expect(player.x).toBe(200 - settings.player.bodyRadius);
  });

  it('push the body out of the nearest side that has room, never into a wall', () => {
    // A block moved onto the mech beside the left wall: the side toward the
    // wall has no room, so it leaves by the top, the next nearest.
    const room = arena([{ x: 20, y: 100, w: 96, h: 48 }]);
    const player = run(createPlayer({ x: 34, y: 120 }), NO_INPUT, 1, room, defaults);
    expect(player).toMatchObject({ x: 34, y: 100 - defaults.player.bodyRadius });
    run(player, move(1, 0), 30, room, defaults);
    expect(player.x).toBeGreaterThan(100);
  });

  it('never push the body into a block touching the one it is in', () => {
    const room = arena([
      { x: 100, y: 100, w: 50, h: 100 },
      { x: 150, y: 100, w: 50, h: 100 },
    ]);
    const player = run(createPlayer({ x: 145, y: 150 }), NO_INPUT, 1, room);
    expect(player).toMatchObject({ x: 100 - settings.player.bodyRadius, y: 150 });
  });

  it('find the body somewhere it fits when it grows too big for its gap', () => {
    const room = arena([
      { x: 100, y: 50, w: 16, h: 200 },
      { x: 136, y: 50, w: 16, h: 200 },
    ]);
    const grown = tuned({ bodyRadius: 32 });
    const player = run(createPlayer({ x: 126, y: 150 }), NO_INPUT, 1, room, grown);
    expect(fitsIn(room, player, 32)).toBe(true);
    const settled = { x: player.x, y: player.y };
    run(player, NO_INPUT, 30, room, grown);
    expect(player).toMatchObject(settled);
  });
});

describe('in rooms of random blocks', () => {
  /** A whole number of 8 px cells, so blocks often touch walls and each other. */
  const cells = (rng: Rng, min: number, max: number) => rng.int(min / 8, max / 8) * 8;
  const DIRECTIONS = [-1, 0, 1].flatMap((x) => [-1, 0, 1].map((y) => [x, y] as const));

  /** Walks the player about at random, checking it fits after every step. */
  function wander(rng: Rng, cover: Rect[], player: Player, body: PlayerTuning, steps: number) {
    const room = arena(cover);
    let input = NO_INPUT;
    for (let step = 0; step < steps; step++) {
      if (step % 20 === 0) {
        const [x, y] = DIRECTIONS[rng.int(0, DIRECTIONS.length - 1)] ?? [0, 0];
        input = move(x, y);
      }
      run(player, input, 1, room, body);
      if (!fitsIn(room, player, body.player.bodyRadius)) return false;
    }
    return true;
  }

  it('the body never ends a step in cover or off the floor', () => {
    const rng = createRng(3);
    for (let trial = 0; trial < 150; trial++) {
      const body = tuned({ bodyRadius: rng.int(4, 32), moveSpeed: rng.int(0, 120) * 5 });
      const cover = Array.from({ length: 6 }, () => {
        const w = cells(rng, 16, 96);
        const h = cells(rng, 16, 96);
        return { x: 20 + cells(rng, 0, 360 - w), y: 20 + cells(rng, 0, 260 - h), w, h };
      });
      const room = arena(cover);
      let start = { x: 0, y: 0 };
      for (let tries = 0; tries < 200 && !fitsIn(room, start, body.player.bodyRadius); tries++) {
        start = { x: rng.int(20, 380), y: rng.int(20, 280) };
      }
      if (!fitsIn(room, start, body.player.bodyRadius)) continue;
      expect(wander(rng, cover, createPlayer(start), body, 300), `trial ${trial}`).toBe(true);
    }
  });

  it('the body never gets past a wall of touching blocks with a gap narrower than itself', () => {
    const rng = createRng(4);
    for (let trial = 0; trial < 150; trial++) {
      const radius = rng.int(4, 32);
      const body = tuned({ bodyRadius: radius, moveSpeed: rng.int(0, 120) * 5 });
      // A row of touching blocks across the room at y 150, split by one gap
      // narrower than the body, in the middle or against a wall.
      const gap = rng.next() * 2 * radius * 0.999;
      const cut = [FLOOR.x, FLOOR.x + FLOOR.w - gap, rng.int(60, 300)][rng.int(0, 2)] ?? 60;
      const cover: Rect[] = [];
      const row = (from: number, to: number) => {
        for (let x = from; to - x >= MIN_BLOCK_SIZE;) {
          const w =
            to - x < 2 * MIN_BLOCK_SIZE
              ? to - x
              : rng.int(MIN_BLOCK_SIZE, Math.floor(to - x - MIN_BLOCK_SIZE));
          cover.push({ x, y: 150, w, h: 16 });
          x += w;
        }
      };
      row(FLOOR.x, cut);
      row(cut + gap, FLOOR.x + FLOOR.w);
      const player = createPlayer({ x: rng.int(20 + radius, 380 - radius), y: 20 + radius });
      const downward = DIRECTIONS.filter(([, y]) => y >= 0);
      const room = arena(cover);
      for (let step = 0; step < 300; step++) {
        const [x, y] = downward[Math.floor(step / 15 + trial) % downward.length] ?? [0, 1];
        run(player, move(x, y), 1, room, body);
        expect(player.y, `trial ${trial}, step ${step}`).toBeLessThan(150);
      }
    }
  });
});
