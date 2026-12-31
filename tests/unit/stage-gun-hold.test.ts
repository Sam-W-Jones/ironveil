import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { createBodyMotion } from '../../src/models/bodyMotion';
import type { Mech } from '../../src/models/mech';
import { SIDES } from '../../src/models/motion';
import { placeOutlet, type Outlet } from '../../src/models/part';
import { armMuzzle } from '../../src/sim/arms';
import type { Build } from '../../src/sim/build';
import { statsOf } from '../../src/sim/world';
import { spaceOf } from '../../src/stage/fightStage';
import { turnBetween } from '../../src/stage/footwork';
import { MechMotion } from '../../src/stage/mechMotion';
import { seenAt } from '../../src/stage/space';
import { show } from './stages';
import { makeWorld } from './worlds';

/** What a body that is thrown about must not change (plan, Phase 11, 6): where its shots are seen to leave, and that it is seen where it is hit. */

const SLOTS = { left: 'leftArm', right: 'rightArm' } as const;
const HAND = ['autocannon', 'echo-carbine', 'rotary-cannon', 'beam-cutter', 'charge-lance'];
const SHOULDER = ['scattergun', 'missile-pod', 'siege-mortar'];
const LEGS = ['biped-legs', 'sprint-legs', 'hover-legs', 'slip-legs'];
const HEAVY = ['quad-legs', 'siege-legs', 'crawler-legs'];

interface Frame {
  readonly mech: Mech;
  readonly world: ReturnType<typeof makeWorld>;
  readonly aimAt: { x: number; y: number };
  /** Whether each arm has fired since the last. */
  readonly fired: Record<'left' | 'right', boolean>;
}

/** A hard fight, the same each time: it turns back and dashes, its aim swings and jumps, and it hardly lets go of the trigger. */
function fight(build: Partial<Build>, steps: number, seen: (frame: Frame) => void): void {
  const world = makeWorld(5, 0);
  world.invulnerable = true;
  world.arena = { ...world.arena, cover: [] };
  const { player } = world;
  Object.assign(player.build, build);
  const stage = show(world);
  const charges = Object.values(build).some((id) => id?.endsWith('lance'));
  const was = { left: 0, right: 0 };
  let dice = 7;
  const chance = (): number => (dice = (dice * 16807) % 2147483647) / 2147483647;
  let [moveX, moveY, aim, spin, far] = [1, 0, 0, 0, 180];
  for (let i = 0; i < steps; i++) {
    if (i % 14 === 0) {
      moveX = Math.round(chance() * 2 - 1);
      moveY = Math.round(chance() * 2 - 1);
      spin = (chance() - 0.5) * 0.35;
      far = 90 + chance() * 250;
      if (chance() < 0.25) aim += (chance() - 0.5) * 6;
    }
    aim += spin;
    const aimAt = { x: player.x + Math.cos(aim) * far, y: player.y + Math.sin(aim) * far };
    const fire = !charges || i % 50 < 40;
    stage.play(1, { moveX, moveY, aimAt, fire, dash: chance() < 0.02 });
    const { armShots } = world.tally;
    const fired = { left: armShots.leftArm > was.left, right: armShots.rightArm > was.right };
    Object.assign(was, { left: armShots.leftArm, right: armShots.rightArm });
    const { mech } = stage.mech as unknown as { mech: Mech };
    mech.rig.root.updateMatrixWorld(true);
    if (i > 20) seen({ mech, world, aimAt, fired });
  }
}

const [at, way, spot, along] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];

/** The middle of a gun's muzzles, and the way they point. */
function muzzleOf(muzzles: readonly Outlet[]): void {
  at.set(0, 0, 0);
  way.set(0, 0, 0);
  for (const muzzle of muzzles) {
    placeOutlet(muzzle, spot, along);
    at.add(spot);
    way.add(along);
  }
  at.divideScalar(muzzles.length);
}

/** How far a gun is off its shots each time it fires: how many degrees from their way, and how many pixels beside and beyond where they start. */
function offTheMark(
  gun: string,
  legs: string,
): { turned: number[]; beside: number[]; past: number[] } {
  const [turned, beside, past] = [[] as number[], [] as number[], [] as number[]];
  fight({ leftArm: gun, rightArm: gun, legs }, 500, ({ mech, world, aimAt, fired }) => {
    const { player, tuning } = world;
    const space = spaceOf(tuning.stage);
    for (const side of SIDES) {
      const settings = statsOf(world).guns[SLOTS[side]];
      const part = mech.parts[side];
      if (!fired[side] || !settings || !part) continue;
      muzzleOf(part.muzzles);
      const seen = seenAt(space, at);
      const ahead = seenAt(space, at.addScaledVector(way.normalize(), 50));
      const { shotAngle } = player.weapon.guns[SLOTS[side]];
      const points = Math.atan2(ahead.y - seen.y, ahead.x - seen.x);
      turned.push(Math.abs(turnBetween(shotAngle, points)) * (180 / Math.PI));
      const from = armMuzzle(player, SLOTS[side], aimAt, settings, tuning.arms);
      const [dx, dy] = [seen.x - from.x, seen.y - from.y];
      const [cos, sin] = [Math.cos(shotAngle), Math.sin(shotAngle)];
      beside.push(Math.abs(dy * cos - dx * sin));
      past.push(dx * cos + dy * sin - from.reach);
    }
  });
  return { turned, beside, past };
}

const mean = (row: readonly number[]): number => row.reduce((sum, x) => sum + x, 0) / row.length;
describe('a gun that fires', () => {
  it.each(HAND)('in the hand, points along its shots and is on their line: %s', (gun) => {
    for (const legs of [LEGS[0], LEGS[1], HEAVY[0]]) {
      const { turned, beside, past } = offTheMark(gun, legs);
      expect(turned.length).toBeGreaterThan(10);
      expect(Math.max(...turned)).toBeLessThan(1);
      expect(mean(beside)).toBeLessThan(1.5);
      expect(Math.max(...beside)).toBeLessThan(12);
      // Along it they start near the muzzle: an arm is only so long.
      expect(Math.abs(mean(past))).toBeLessThan(5);
    }
  });

  it('is not held inside the chest, whichever way it points', () => {
    // Standing, the shots leave nearest to the body: a hand that went where they start would be in it.
    for (let way = 0; way < 8; way++) {
      const world = makeWorld(5, 0);
      world.invulnerable = true;
      Object.assign(world.player.build, { leftArm: 'autocannon', rightArm: 'autocannon' });
      const stage = show(world);
      const { player } = world;
      const angle = (way / 8) * Math.PI * 2;
      const aimAt = { x: player.x + Math.cos(angle) * 180, y: player.y + Math.sin(angle) * 180 };
      stage.play(45, { aimAt, fire: true });
      const { mech } = stage.mech as unknown as { mech: Mech };
      mech.rig.root.updateMatrixWorld(true);
      const { nodes } = mech.rig;
      const scale = mech.rig.root.scale.y;
      for (const side of SIDES) {
        const shoulder = nodes[`${side}UpperArm`].getWorldPosition(at);
        const far = nodes[`${side}Hand`].getWorldPosition(spot).distanceTo(shoulder) / scale;
        expect(far, `${side} at ${way}`).toBeGreaterThan(1.5);
      }
    }
  });

  it.each(SHOULDER)('on the shoulder, points along its shots: %s', (gun) => {
    const { turned, beside } = offTheMark(gun, LEGS[0]);
    expect(turned.length).toBeGreaterThan(5);
    expect(Math.max(...turned)).toBeLessThan(1);
    expect(mean(beside)).toBeLessThan(11);
  });
});

describe('a body that is thrown about', () => {
  it.each([...LEGS, ...HEAVY])('stays where it is hit, on %s', (legs) => {
    let [most, sum, frames] = [0, 0, 0];
    fight({ legs, leftArm: 'autocannon', rightArm: null }, 700, ({ mech, world }) => {
      const { player, tuning } = world;
      const waist = mech.rig.nodes.pelvis.localToWorld(at.set(0, 0.85, 0));
      const seen = seenAt(spaceOf(tuning.stage), waist);
      const off = Math.hypot(seen.x - player.x, seen.y - player.y);
      most = Math.max(most, off);
      sum += off;
      frames += 1;
    });
    // In pixels: a mech is some sixty tall. The largest machines ride lower than their dot, as they always have.
    expect(sum / frames).toBeLessThan(HEAVY.includes(legs) ? 7 : 3);
    expect(most).toBeLessThan(HEAVY.includes(legs) ? 13 : 7);
  });

  it('starts at rest in a mech built behind the refit bay, and goes on in one built in a fight', () => {
    const thrown = (bay: boolean): number => {
      const world = makeWorld(5, 0);
      const stage = show(world);
      const mechOf = (): Mech => (stage.mech as unknown as { mech: Mech }).mech;
      stage.play(8, { moveX: 1 });
      const worn = mechOf();
      world.player.build.legs = 'sprint-legs';
      if (bay) world.refit = { salvageId: 0, selected: 'core', closing: null } as never;
      stage.draw();
      expect(mechOf()).not.toBe(worn);
      const { tipForward, tipSide } = mechOf().rig.motion.body;
      return Math.hypot(tipForward, tipSide);
    };
    expect(thrown(false)).toBeGreaterThan(0.2);
    // The helper lets a moment pass, so it is already off again.
    expect(thrown(true)).toBeLessThan(thrown(false) / 2);
  });

  it('gives way to a scene that poses the mech itself', () => {
    let last: Frame | null = null;
    fight({ legs: 'biped-legs' }, 60, (frame) => (last = frame));
    const drawn = last as Frame | null;
    if (!drawn) throw new Error('nothing was drawn');
    const { mech, world } = drawn;
    const { body, flight } = mech.rig.motion;
    expect(Math.hypot(body.tipForward, body.tipSide)).toBeGreaterThan(0.05);
    new MechMotion().rest(mech, 1, world);
    expect(body).toEqual(createBodyMotion());
    expect(flight.legs.left).toMatchObject({ throwAhead: 0, throwAcross: 0, tuck: 0 });
  });

  it('holds together with every part there is on it', () => {
    const { content } = makeWorld(1, 0);
    const ids = (slot: string): (string | null)[] => [
      null,
      ...[...content.parts.values()].filter((part) => part.slot === slot).map(({ id }) => id),
    ];
    const [arms, heads, backs, cores] = ['arm', 'head', 'back', 'core'].map(ids);
    for (let i = 0; i < arms.length; i++) {
      const build = {
        leftArm: arms[i],
        rightArm: arms[(i * 5 + 1) % arms.length],
        head: heads[i % heads.length],
        back: backs[i % backs.length],
        core: cores[1 + (i % (cores.length - 1))] ?? undefined,
        legs: [...LEGS, ...HEAVY][i % 7],
      };
      fight(build as Partial<Build>, 160, ({ mech }) => {
        const { rig } = mech;
        const scale = rig.root.scale.y;
        const waist = rig.nodes.pelvis.getWorldPosition(new Vector3());
        for (const [name, node] of Object.entries(rig.nodes)) {
          const far = node.getWorldPosition(spot).distanceTo(waist) / scale;
          // Nothing on a mech is further from its hips than its own height.
          expect(far, `${name} of ${JSON.stringify(build)}`).toBeLessThan(11);
        }
      });
    }
  });
});
