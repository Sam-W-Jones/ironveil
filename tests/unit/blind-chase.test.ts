import { describe, expect, it } from 'vitest';
import { isClear } from '../../src/sim/sight';
import { moveEnemy } from '../../src/sim/enemyMoves';
import { enemyContext } from '../../src/sim/world';
import { distance, openRoom, put } from './foes';

/** An enemy that has stopped at its range with no line to you goes on round, by the way it has, until it has one. */

const NEVER = -1e9;
const BLOCK = { x: 480, y: 350, w: 40, h: 200 };

/** How far it may drift and still be said to stand in one place, in pixels. */
const STAND = 40;

/** The longest, in seconds, that an enemy stayed within a few steps' walk of one spot with no clear line to you. */
function blindFor(
  id: string,
  you: { x: number; y: number },
  from: { x: number; y: number },
): number {
  const world = openRoom({ cover: [BLOCK], you });
  const enemy = put(world, id, from, { idle: NEVER });
  const context = enemyContext(world);
  let anchor = { x: enemy.x, y: enemy.y };
  let since = 0;
  let longest = 0;
  for (let n = 0; n < 900; n++) {
    moveEnemy(enemy, context);
    const sees = isClear(enemy, world.player, world.tuning.enemies.sightRadius, world.arena);
    if (sees || distance(anchor, enemy) > STAND) {
      anchor = { x: enemy.x, y: enemy.y };
      since = n;
    }
    longest = Math.max(longest, n - since);
  }
  return longest / 60;
}

describe('an enemy that keeps its distance from you', () => {
  // Inside its near range, with the block between you: backing off would hold it there, blind.
  for (const id of ['lancer', 'paragon'])
    for (const [name, you, from] of [
      ['near', { x: 531, y: 450 }, { x: 440, y: 450 }],
      ['at its near range', { x: 600, y: 450 }, { x: 280, y: 450 }],
      ['in its middle range', { x: 600, y: 450 }, { x: 200, y: 450 }],
    ] as const) {
      it(`goes round cover to find a line, a ${id} ${name}`, () => {
        expect(blindFor(id, you, from)).toBeLessThan(1);
      });
    }

  it('keeps backing off from you when it has a line, as before', () => {
    const world = openRoom({ you: { x: 600, y: 450 } });
    const enemy = put(world, 'lancer', { x: 500, y: 450 }, { idle: NEVER });
    const context = enemyContext(world);
    for (let n = 0; n < 60; n++) moveEnemy(enemy, context);
    expect(enemy.x).toBeLessThan(500 - 20);
  });

  it('holds its place when it does not seek a line, as a mortar does', () => {
    const world = openRoom({ cover: [BLOCK], you: { x: 600, y: 450 } });
    const enemy = put(world, 'mortar', { x: 300, y: 450 }, { idle: NEVER });
    const context = enemyContext(world);
    for (let n = 0; n < 60; n++) moveEnemy(enemy, context);
    expect(distance(enemy, { x: 300, y: 450 })).toBeLessThan(1);
  });
});

describe('an enemy that chases you to a range', () => {
  // You stand against each side of the block, the enemy on the far side of it.
  const hugged = [
    { name: 'east', you: { x: 531, y: 450 }, from: { x: 430, y: 450 } },
    { name: 'west', you: { x: 469, y: 450 }, from: { x: 570, y: 450 } },
    { name: 'north', you: { x: 500, y: 339 }, from: { x: 500, y: 600 } },
    { name: 'south', you: { x: 500, y: 561 }, from: { x: 500, y: 300 } },
  ];
  for (const id of ['bulwark', 'husk'])
    for (const { name, you, from } of hugged) {
      it(`does not stand blind behind cover: a ${id}, you against its ${name} side`, () => {
        expect(blindFor(id, you, from)).toBeLessThan(1);
      });
    }
});

describe('an enemy that has two ways round cover as long as each other', () => {
  // The block is a little nearer one end than the other from where it stands and from where you do, so the
  // two ways tie by the grid's count, and a pixel's move once sent it back and forth for good.
  const wide = { x: 595, y: 428, w: 210, h: 44 };
  for (const [id, from] of [
    ['bulwark', { x: 754, y: 404 }],
    ['ram', { x: 754, y: 404 }],
    ['husk', { x: 754, y: 404 }],
  ] as const) {
    it(`goes one way and keeps to it: a ${id}`, () => {
      const world = openRoom({ cover: [wide], you: { x: 660, y: 503 } });
      const enemy = put(world, id, from, { idle: NEVER });
      const context = enemyContext(world);
      let seen = -1;
      for (let n = 0; n < 900 && seen < 0; n++) {
        moveEnemy(enemy, context);
        if (isClear(enemy, world.player, world.tuning.enemies.sightRadius, world.arena)) seen = n;
      }
      expect(seen, `${id} found no line in 15 s`).toBeGreaterThanOrEqual(0);
    });
  }
});
