import { describe, expect, it } from 'vitest';
import { spawnBullet } from '../../src/sim/bullets';
import { isDown } from '../../src/sim/armour';
import { statsOf } from '../../src/sim/world';
import { summaryModel } from '../../src/menu/summaryModel';
import { endRun, visit } from '../../src/sim/run';
import { DEFAULT_BINDINGS } from '../../src/input/bindings';
import { mapPicture } from '../../src/game/runMap';
import { howToPlay } from '../../src/menu/howToPlayModel';
import { bayTotals } from '../../src/bay/bayTotals';
import { mechStats } from '../../src/sim/build';
import { createWeapon, pullTriggers, type GunSettings } from '../../src/sim/weapon';
import type { HeatSettings } from '../../src/sim/heat';
import { makeRun, press } from './runWorlds';
import { onArms } from './onArms';

/** Sentences the game tells the player, held against what the simulation does. */

describe('the summary row for damage taken', () => {
  it('never claims more armour pips than the core has, once parts are being lost', () => {
    const { world, run } = makeRun(3, false);
    const { player, enemyBullets } = world;
    for (let n = 0; n < 4000 && !isDown(player.armour); n++) {
      // One hit at a time, after the last one's grace has gone.
      if (
        enemyBullets.count === 0 &&
        !(player.armour.sinceHit !== null && player.armour.sinceHit < 80)
      ) {
        spawnBullet(enemyBullets, player.x, player.y, 0, 10, 8);
      }
      press(world);
    }
    expect(isDown(player.armour)).toBe(true);
    endRun(world, run, 'lost');
    const row = Object.fromEntries(summaryModel(world)!.rows)['Damage taken'];
    const pips = statsOf(world).armour.pips;
    const said = Number.parseInt(row ?? '0', 10);
    // More was taken than the core had pips, so the row must not call it pips.
    expect(said).toBeGreaterThan(pips);
    expect(row).not.toMatch(/pip/);
  });
});

describe('what How to play says of the map', () => {
  it('calls a dim room one you have been in, since a start room or bay is never cleared', () => {
    const { world, run } = makeRun(3);
    const before = run.roomId;
    expect(visit(world, 0, 'bay')).toBe(true);
    const cells = mapPicture(run, world.tuning, 0).cells;
    expect(cells.filter(({ state }) => state === 'been')).toHaveLength(1);
    expect(run.rooms[before]!.cleared).toBe(false);
    const text = howToPlay(world.tuning, DEFAULT_BINDINGS, 3)
      .columns.flat()
      .flatMap(({ lines }) => lines)
      .join(' ');
    expect(text).toContain('a dim one you have been in');
    expect(text).not.toContain('you have cleared');
  });
});

describe('what the bay says of a heat load at the limit', () => {
  const gun: GunSettings = {
    patternId: 'autocannon',
    fireRate: 8,
    heatPerShot: 4,
    barrelLength: 24,
    charge: null,
    single: false,
  };

  it('still lets an arm fire a shot each lockout, so the words must not say it cannot', () => {
    const heat: HeatSettings = {
      capacity: 100,
      coolRate: 30,
      coolDelayMs: 400,
      lockoutMs: 1500,
      floor: 100,
    };
    const weapon = createWeapon();
    let shots = 0;
    for (let i = 0; i < 300; i++) {
      shots += pullTriggers(weapon, true, onArms(gun), heat).leftArm ? 1 : 0;
    }
    // Five seconds: a shot, then the lock, again and again.
    expect(shots).toBeGreaterThanOrEqual(3);
    expect(shots).toBeLessThanOrEqual(4);

    const { world } = makeRun(3);
    const stats = mechStats(world.player.build, world.content, world.tuning);
    const full = { ...stats, budget: { ...stats.budget, heatLoad: stats.heat.capacity } };
    const total = bayTotals(full, null, world.content).find(({ id }) => id === 'heat');
    expect(total?.over).toBe(true);
    expect(total?.cost).toBe('Heat load at the limit: every shot overheats the arms');
  });
});
