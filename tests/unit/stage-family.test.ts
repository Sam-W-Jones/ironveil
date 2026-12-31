import { Box3, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { Build } from '../../src/sim/build';
import { discIn } from '../../src/sim/discus';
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
    const shield = () => stage.mech.shown!.partIn('right')!.root;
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

  it('a shield in the air drawn as wide as what it hurts, and turning flat', () => {
    const world = fight({ leftArm: 'arc-blade', rightArm: 'bulwark-shield' });
    const stage = show(world);
    while (world.enemies.length === 0) stage.play(1);
    Object.assign(world.enemies[0]!, { x: world.player.x + 50, y: world.player.y });
    for (let i = 0; i < 90 && world.player.gear.disc === null; i++) {
      stage.play(1, { fire: true, aimAt: world.enemies[0]! });
    }
    stage.play(6);
    const i = discIn(world);
    const laid = noteMarks(stage.marks);
    stage.draw();
    const { x, y, radius } = world.playerBullets;
    const rim = laid.filter((mark) => mark.kind === 'arc' && mark.x === x[i] && mark.y === y[i]);
    expect(rim).toHaveLength(3);
    for (const { reach } of rim) expect(reach / radius[i]!).toBeCloseTo(1.15, 1);
    const size = new Box3().setFromObject(stage.mech.root.children[1]!).getSize(new Vector3());
    expect(size.y).toBeLessThan(Math.max(size.x, size.z) / 2);
  });

  it('what a drone calls the shells down on', () => {
    const world = fight({ leftArm: 'siege-mortar', rightArm: 'spotter-drone' });
    const stage = show(world);
    while (world.enemies.length === 0) stage.play(1);
    const [enemy] = world.enemies;
    Object.assign(enemy!, { x: world.player.x + 120, y: world.player.y });
    stage.play(1);
    const corners = (): number => {
      const laid = noteMarks(stage.marks);
      stage.draw();
      return laid.filter(({ kind, x }) => kind === 'arc' && x === enemy!.x).length;
    };
    expect(corners()).toBe(4);
    // Without the drone the shells go where you point, and nothing is picked out.
    world.player.build.rightArm = null;
    expect(corners()).toBe(0);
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
