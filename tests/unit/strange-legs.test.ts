import { describe, expect, it } from 'vitest';
import { spawnBullet } from '../../src/sim/bullets';
import { emptyRoom } from '../../src/sim/room';
import { statsOf } from '../../src/sim/world';
import { dummy, hold, strangeRoom } from './strangeFit';

/** The strange legs: what each says it does, it does. */

describe('Fold legs', () => {
  it('mark where a dash began, and go back there with the next, through cover, unhurt', () => {
    const cover = [{ x: 520, y: 300, w: 60, h: 300 }];
    const world = strangeRoom({ legs: 'fold-legs' }, { cover });
    const { player } = world;
    hold(world, { moveY: 1, dash: true });
    expect(player.strange.mark).toEqual({ x: 300, y: 450 });
    hold(world, { moveY: 1 }, 40);
    // Round the cover, to the far side of it from the mark.
    hold(world, { moveX: 1 }, 120);
    hold(world, { moveY: -1 }, 60);
    expect(player.x).toBeGreaterThan(600);
    world.invulnerable = false;
    spawnBullet(world.enemyBullets, 420, 450, 0, 0, 6);
    hold(world, { moveX: 1, dash: true });
    hold(world, { moveX: 1 }, 8);
    expect(player.strange.mark).toBeNull();
    hold(world, {}, 2);
    expect(Math.hypot(player.x - 300, player.y - 450)).toBeLessThan(8);
    expect([world.tally.strange.folds, world.tally.playerHits]).toEqual([1, 0]);
    // And the one after that marks again.
    hold(world, {}, 60);
    hold(world, { moveX: 1, dash: true });
    expect(player.strange.mark).not.toBeNull();
  });

  it('forget the mark with the room, and with the legs', () => {
    for (const lose of ['room', 'legs'] as const) {
      const world = strangeRoom({ legs: 'fold-legs' });
      hold(world, { moveX: 1, dash: true });
      if (lose === 'room') emptyRoom(world);
      else world.player.armour.offline.legs = true;
      hold(world, {}, 1);
      expect(world.player.strange.mark).toBeNull();
    }
  });
});

describe('Weightless', () => {
  it('keep all the speed you gather, until a wall takes it', () => {
    const world = strangeRoom({ legs: 'weightless' });
    const { player } = world;
    hold(world, { moveX: 1 }, 40);
    const speed = player.vx;
    expect(speed).toBeGreaterThan(200);
    hold(world, {}, 30);
    expect(player.vx).toBe(speed);
    hold(world, {}, 400);
    expect([player.vx, player.x]).toEqual([0, 1200 - 24 - 14]);
  });

  it('go faster with every dash, up to their top speed, and no weight slows them', () => {
    const world = strangeRoom({
      legs: 'weightless',
      leftArm: 'siege-mortar',
      rightArm: 'siege-mortar',
    });
    const { player } = world;
    const { drift, moveSpeed } = statsOf(world).player;
    expect(moveSpeed).toBe(230);
    hold(world, { moveX: 1, dash: true });
    hold(world, {}, 15);
    expect(player.vx).toBeCloseTo(drift!.dashAdds, 9);
    for (let k = 0; k < 6; k++) {
      hold(world, { moveX: k % 2 ? 1 : -1, dash: true });
      hold(world, {}, 60);
    }
    expect(Math.hypot(player.vx, player.vy)).toBeLessThanOrEqual(drift!.topSpeed + 1e-9);
  });

  it('make your shots hit harder the faster you go', () => {
    const damages = [0, 1].map((quick) => {
      const world = strangeRoom({ legs: 'weightless', leftArm: 'autocannon' });
      if (quick) world.player.vy = -520;
      hold(world, { fire: true, aimAt: { x: 1100, y: 450 } });
      return world.playerBullets.damage[0]!;
    });
    expect(damages[0]).toBeCloseTo(0.7, 9);
    expect(damages[1]).toBeCloseTo(2.2, 9);
  });

  it('hurt what you run into at speed, and its touch does not hurt you', () => {
    for (const speed of [520, 60]) {
      const world = strangeRoom({ legs: 'weightless' });
      world.invulnerable = false;
      const husk = dummy(world, 380, 450);
      Object.assign(husk, { def: { ...husk.def, contactDamage: 1 } });
      world.player.vx = speed;
      hold(world, {}, speed === 520 ? 20 : 90);
      const fast = speed === 520;
      expect([husk.harm > 6, world.tally.playerHits]).toEqual([fast, fast ? 0 : 1]);
      expect(world.tally.strange.rams).toBe(fast ? 1 : 0);
    }
  });
});
