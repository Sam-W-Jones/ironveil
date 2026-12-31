import { describe, expect, it } from 'vitest';
import { loadBuiltInContent } from '../../src/data/content';
import type { Build } from '../../src/sim/build';
import { spawnBullet } from '../../src/sim/bullets';
import { attacksOf, type Enemy } from '../../src/sim/enemies';
import { hurtId } from '../../src/sim/pair';
import { addEnemy } from '../../src/sim/spawning';
import { stepsIn } from '../../src/sim/time';
import { isPlain, upgradedId } from '../../src/sim/madeParts';
import { nextPattern } from '../../src/sim/scanner';
import { enemyContext, type World } from '../../src/sim/world';
import { hold, strangeRoom } from './strangeFit';

/** The two with one health, against what looks ahead at them and what strikes all round you. */

function twain(parts: Partial<Build>, idle: boolean): { world: World; both: [Enemy, Enemy] } {
  const world = strangeRoom(parts, { you: { x: 600, y: 450 } });
  addEnemy(world.spawner, 'twain', world.enemies, enemyContext(world));
  const both = world.enemies as [Enemy, Enemy];
  expect(both).toHaveLength(2);
  if (idle) for (const one of both) one.idle = -1e9;
  return { world, both };
}

/** Every head, and every head an upgrade has been made of. */
const content = loadBuiltInContent();
const heads = [...content.parts.values()].flatMap((part) =>
  part.slot === 'head' && isPlain(part)
    ? [part.id, ...(content.upgradesOf.get(part.id) ?? []).map(({ id }) => upgradedId(part.id, id))]
    : [],
);

describe('a pair, as it changes places', () => {
  it.each(heads)('is looked at by a %s without a slip', (head) => {
    const { world, both } = twain({ head, leftArm: 'beam-cutter' }, false);
    const [first] = both;
    // In the last phase one has more attacks than the other.
    for (const one of both) one.phase = 2;
    const { swapMs } = first.def.phases[1]!.pair!;
    for (let swap = 0; swap < 3; swap++) {
      for (const one of both) if (!one.attack) one.next = attacksOf(one).length - 1;
      first.pair!.age = Math.ceil(stepsIn(swapMs));
      const { firstNear } = first.pair!;
      for (let k = 0; k < 600 && first.pair!.firstNear === firstNear; k++) {
        hold(world, { fire: true, aimAt: { x: first.x, y: first.y } });
      }
      expect(first.pair!.firstNear).toBe(!firstNear);
      hold(world, {}, 60);
    }
  });

  it('has no next pattern to show until each has its new attacks', () => {
    const { world, both } = twain({ head: 'scanner' }, false);
    both[0].pair!.age = 1e6;
    let crossing = 0;
    for (let k = 0; k < 240; k++) {
      hold(world, {});
      if (both[0].pair!.sign === null && !both[0].pair!.crossing) continue;
      crossing += 1;
      for (const one of both)
        if (!one.attack) expect(nextPattern(one, world.content, world.tuning.enemies)).toBeNull();
    }
    expect(crossing).toBeGreaterThan(10);
  });
});

describe('a pair, struck by what goes off round you', () => {
  /** What sets each off, with one of the two beside you. */
  const BLOWS: [string, Partial<Build>, (world: World, stand: () => void) => void][] = [
    [
      'a stomp',
      { legs: 'biped-legs^stomp' },
      (world, stand) => {
        hold(world, { moveX: 1, dash: true });
        for (let k = 0; k < 40; k++) {
          stand();
          hold(world, {});
        }
      },
    ],
    [
      'a flashpoint',
      { core: 'fission-core^flashpoint', leftArm: 'autocannon' },
      (world) => {
        world.player.weapon.heat.value = 99.9;
        hold(world, { fire: true, aimAt: { x: world.player.x, y: 0 } });
      },
    ],
    [
      'a bloom',
      { head: 'pyrometer^bloom' },
      (world) => {
        world.player.weapon.heat.value = 90;
        hold(world, {}, 5);
        world.player.weapon.heat.value = 1;
        hold(world, {}, 5);
      },
    ],
    [
      'a riposte',
      { back: 'aegis-projector^riposte' },
      (world) => {
        world.invulnerable = false;
        hold(world, { ability: true });
        spawnBullet(world.enemyBullets, world.player.x, world.player.y - 40, Math.PI / 2, 300, 4);
        hold(world, {}, 12);
      },
    ],
  ];

  it.each(BLOWS)('is hurt as one by %s, whichever of them it reaches', (_, parts, setOff) => {
    const harms: number[] = [];
    for (const near of [[0], [1], [0, 1]]) {
      const { world, both } = twain(parts, true);
      const stand = (): void => {
        const { x, y } = world.player;
        both.forEach((one, k) => {
          const at = near.includes(k) ? { x: x + 40, y: y + 55 - 110 * k } : { x: 1150, y: 60 };
          Object.assign(one, { ...at, prevX: at.x, prevY: at.y });
          one.def.move = { kind: 'stand' };
          one.def.pair!.move = { kind: 'stand' };
        });
      };
      stand();
      setOff(world, stand);
      expect(both[0].harm).toBeGreaterThan(0);
      expect(both[0].harm).toBe(both[1].harm);
      expect(hurtId(both[0])).toBe(hurtId(both[1]));
      harms.push(both[0].harm);
    }
    // One health, so it is hurt once and not twice where both are in reach.
    expect(new Set(harms).size).toBe(1);
  });
});
