import { describe, expect, it } from 'vitest';
import type { Build } from '../../src/sim/build';
import type { World } from '../../src/sim/world';
import { noteMarks, show } from './stages';
import { makeWorld } from './worlds';

/** What Phase 12's heads, back parts and couplings show in a fight. */

/** A fight with this many enemies up, which nothing you do will end. */
function fight(build: Partial<Build>, enemies = 1): World {
  const world = makeWorld(11, enemies);
  Object.assign(world.player.build, build);
  world.tuning.enemies.warmupMs = 0;
  for (const def of world.content.enemies.values()) Object.assign(def, { health: 1e6 });
  world.invulnerable = true;
  return world;
}

const HELD = { fire: true, aimAt: { x: 700, y: 200 } };

describe('what the heads and back parts for a kind of arm show', () => {
  it('a line from each beam arm, and none from any other', () => {
    const lines = (build: Partial<Build>): number => {
      const stage = show(fight({ head: 'laser-sight', ...build }));
      stage.play(20, { aimAt: HELD.aimAt });
      const laid = noteMarks(stage.marks);
      stage.draw();
      // None is as short as the strokes of a mark.
      return laid.filter(({ kind, reach }) => kind === 'band' && reach > 60).length;
    };
    expect(lines({ leftArm: 'beam-cutter', rightArm: 'charge-lance' })).toBe(2);
    expect(lines({ leftArm: 'autocannon', rightArm: 'charge-lance' })).toBe(1);
  });

  it('the shield in the air while it is thrown, and on your arm when it is not', () => {
    const world = fight({ leftArm: 'arc-blade', rightArm: 'bulwark-shield' });
    const stage = show(world);
    while (world.enemies.length === 0) stage.play(1);
    const shield = () => stage.mech.worn!.partIn('right')!.root;
    let away = 0;
    for (let i = 0; i < 240; i++) {
      const [enemy] = world.enemies;
      Object.assign(enemy!, { x: world.player.x + 50, y: world.player.y });
      stage.play(1, { fire: true, aimAt: enemy! });
      const thrown = world.player.gear.disc !== null;
      expect(shield().visible).toBe(!thrown);
      expect(stage.mech.root.children.length).toBe(thrown ? 2 : 1);
      if (thrown) away += 1;
    }
    expect(away).toBeGreaterThan(10);
  });

  it('nothing of yours in the enemy’s colours, and no more lights than leave room for theirs', () => {
    const builds: Partial<Build>[] = [
      { leftArm: 'missile-pod', rightArm: 'missile-pod', back: 'missile-rack^decoys' },
      { leftArm: 'missile-pod', head: 'fire-director^dangerclose', back: 'missile-rack^ripple' },
      { leftArm: 'beam-cutter', rightArm: 'beam-cutter', back: 'capacitor-bank^split' },
      { leftArm: 'charge-lance', head: 'pyrometer^bloom', back: 'capacitor-bank^overcharge' },
      { leftArm: 'spotter-drone', rightArm: 'spotter-drone', back: 'drone-cradle^screen' },
      {
        leftArm: 'arc-blade',
        rightArm: 'arc-blade',
        head: 'near-sight^reflex',
        back: 'pulse^standingwave',
      },
      { leftArm: 'echo-carbine', head: 'coolant-head^flashfreeze', back: 'vector-jets^updraft' },
    ];
    for (const build of builds) {
      const name = Object.values(build).join(' ');
      const world = fight(build, 8);
      const { enemyColor } = world.tuning.bullets;
      // Enemies that never fire, so that whatever is drawn is yours.
      for (const def of world.content.enemies.values()) {
        for (const attack of def.attacks) attack.cooldownMs = 1e9;
      }
      const stage = show(world);
      const laid = noteMarks(stage.marks);
      let lit = 0;
      for (let i = 0; i < 240; i++) {
        stage.play(1, { ...HELD, fire: i % 80 < 60, ability: i % 60 === 0, dash: i % 50 === 0 });
        lit = Math.max(lit, stage.marks.lit);
      }
      const theirs = laid.filter(({ colour }) => `#${colour}` === enemyColor.toLowerCase());
      expect(theirs, name).toEqual([]);
      expect(lit, name).toBeLessThan(90);
    }
  });
});
