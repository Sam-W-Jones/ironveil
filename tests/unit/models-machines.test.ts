import { Box3, Mesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { MACHINE_IDS, type MachineId } from '../../src/data/modelIds';
import { bake } from '../../src/models/bake';
import { Footfalls } from '../../src/models/footfalls';
import { Kit } from '../../src/models/kit';
import { floats, Machine, type MachineLegs, type MachineModel } from '../../src/models/machine';
import { MACHINES } from '../../src/models/machines';
import { Part } from '../../src/models/part';
import { quadLegs } from '../../src/models/quadLegs';
import { STANCES } from '../../src/stage/stances';

/** The hit circle each is modelled for, in room pixels, at six pixels to a unit. */
const RADIUS: Readonly<Record<MachineId, number>> = {
  husk: 14,
  gnat: 9,
  ram: 18,
  sentry: 16,
  lancer: 13,
  mortar: 17,
  bulwark: 18,
  minelayer: 15,
  warden: 16,
  gatekeeper: 46,
  loom: 44,
  drover: 40,
  turnstile: 48,
  twain: 22,
};
const UNIT = 6;
const BOSSES: readonly MachineId[] = ['gatekeeper', 'loom', 'drover', 'turnstile', 'twain'];
const LEGGED = MACHINE_IDS.filter((id) => MACHINES[id].legs !== null);
const DT = 1 / 60;

/** Node has no font to draw lettering with, so they go without it. */
const build = (model: MachineModel): Machine => {
  const machine = new Machine(model, { decals: false });
  machine.land();
  return machine;
};

const meshesOf = (machine: Machine): Mesh[] => {
  const meshes: Mesh[] = [];
  machine.root.traverse((node) => {
    if (node instanceof Mesh) meshes.push(node);
  });
  return meshes;
};

/** The quad legs with their hips for a body, to be measured like the rest. */
const quad: MachineModel = {
  body: { seeds: { main: 1, sub: 2, recoil: 3 }, form: quadLegs.pelvis },
  height: quadLegs.height,
  legs: quadLegs,
};

/**
 * How far past its longest any leg is asked to go to a planted foot, walking
 * at `speed` units a second along every course. Below 0 is reach to spare.
 */
function overReach({ height }: MachineModel, legs: MachineLegs, speed: number): number {
  const longest = legs.bones.thigh + legs.bones.shin;
  let worst = -Infinity;
  for (let course = 0; course < 8; course++) {
    const vx = Math.sin((course * Math.PI) / 4) * speed;
    const vz = Math.cos((course * Math.PI) / 4) * speed;
    const falls = new Footfalls(
      legs.legs.map(({ stand }) => stand),
      legs.stepping,
    );
    falls.plant(0, 0, 0);
    for (let i = 1; i <= 150; i++) {
      const [x, z] = [vx * i * DT, vz * i * DT];
      falls.step(x, z, 0, vx, vz, DT);
      legs.legs.forEach(({ hip }, j) => {
        const foot = falls.feet[j];
        if (foot.step !== null) return;
        const rise = height + 0.04 + hip[1] - legs.ankle;
        const far = Math.hypot(foot.x - x - hip[0], rise, foot.z - z - hip[2]);
        worst = Math.max(worst, far - longest);
      });
    }
  }
  return worst;
}

/** What a boss is drawn as: one machine, or both of a pair. */
const bodiesOf = (id: MachineId): readonly MachineModel[] => {
  const model = MACHINES[id];
  return model.second ? [model, model.second] : [model];
};

/** Stands a machine in the last of its stances, and the arms with it. */
const lastStance = (model: MachineModel): Machine => {
  const machine = new Machine(model, { decals: false });
  machine.motion.stance = Math.max(0, ...(model.arms ?? []).map(({ poses }) => poses.length - 1));
  machine.land();
  return machine;
};

describe('the enemies', () => {
  it.each(MACHINE_IDS)('%s has a model of finite geometry, within its budget', (id) => {
    let triangles = 0;
    const all = bodiesOf(id).flatMap((model) => meshesOf(build(model)));
    for (const { geometry } of all) {
      for (const name of ['position', 'normal', 'shade']) {
        const { array } = geometry.getAttribute(name);
        expect(array.length).toBeGreaterThan(0);
        expect(array.every((n) => Number.isFinite(n))).toBe(true);
      }
      triangles += geometry.getAttribute('position').count / 3;
    }
    expect(triangles).toBeLessThan(BOSSES.includes(id) ? 41_000 : 17_000);
    if (id === 'gnat') expect(triangles).toBeLessThan(3_000);
    // Each mesh is drawn on its own, and once more for its shadow.
    expect(all.length).toBeLessThanOrEqual(20);
  });

  it.each(MACHINE_IDS)('%s is about as large as its hit circle', (id) => {
    const box = new Box3().setFromObject(build(MACHINES[id]).root, true);
    const { x, z } = box.getSize(new Vector3());
    const across = (2 * RADIUS[id]) / UNIT;
    expect(Math.max(x, z) / across).toBeGreaterThan(0.9);
    // The Lancer's gun reaches the furthest past its circle.
    expect(Math.max(x, z) / across).toBeLessThan(1.9);
  });

  it.each(MACHINE_IDS)('%s stands on the ground, or floats well clear of it', (id) => {
    const { min } = new Box3().setFromObject(build(MACHINES[id]).root, true);
    if (!floats(MACHINES[id])) {
      expect(min.y).toBeGreaterThan(-0.15);
      expect(min.y).toBeLessThan(0.15);
    } else {
      expect(min.y).toBeGreaterThan(1);
    }
  });

  it.each(MACHINE_IDS)('%s has somewhere to shoot from', (id) => {
    for (const model of bodiesOf(id)) {
      const machine = build(model);
      // Some guns are on arms that are away in the first stance.
      const stances = Math.max(1, ...(model.arms ?? []).map(({ poses }) => poses.length));
      let most = 0;
      for (let stance = 0; stance < stances; stance++) {
        machine.motion.stance = stance;
        machine.land();
        most = Math.max(most, machine.muzzles.length);
      }
      expect(most).toBeGreaterThan(0);
    }
  });

  // 60 to 200 room pixels a second.
  it.each(LEGGED)('%s reaches its planted feet at every speed it may walk', (id) => {
    const model = MACHINES[id];
    // The Sentry stands: only its body turns.
    const speeds = id === 'sentry' ? [0] : [0, 10, 18, 25, 33];
    for (const speed of speeds) {
      expect(overReach(model, model.legs!, speed), `at ${speed}`).toBeLessThanOrEqual(0);
    }
  });

  it.each(LEGGED)('%s draws each planted foot on the ground as it walks', (id) => {
    const machine = build(MACHINES[id]);
    const { legs } = MACHINES[id];
    const { motion } = machine;
    motion.vz = id === 'sentry' ? 0 : 15;
    // The body comes first, then a thigh, a shin and a foot for each leg.
    const feet = legs!.legs.map((_, i) => machine.root.children[3 + i * 3]);
    let planted = 0;
    for (let i = 0; i < 90; i++) {
      motion.z += motion.vz * DT;
      machine.pose(i * DT, DT);
      if (i < 30) continue;
      for (const { position } of feet) {
        expect(position.y).toBeGreaterThan(legs!.ankle - 0.01);
        if (position.y < legs!.ankle + 0.01) planted += 1;
      }
    }
    expect(planted).toBeGreaterThan(60);
  });
});

describe('the quad legs', () => {
  it('stand on the ground and carry a core at the height of the Kestrel', () => {
    const { min, max } = new Box3().setFromObject(build(quad).root, true);
    expect(Math.abs(min.y)).toBeLessThan(0.15);
    // The turning ring reaches up into the core's waist, 0.74 above the pelvis.
    expect(max.y).toBeCloseTo(quadLegs.height + quadLegs.waist, 1);
  });

  it('reach their feet at a run', () => {
    for (const speed of [0, 20, 35, 50]) {
      expect(overReach(quad, quadLegs, speed), `at ${speed}`).toBeLessThanOrEqual(0);
    }
  });

  it('have a hip frame of their own', () => {
    const kit = new Kit(1);
    quadLegs.pelvis(kit);
    expect(bake(kit).geometry.getAttribute('position').count).toBeGreaterThan(1000);
  });
});

describe('moving pieces of machines', () => {
  const turnOf = (machine: Machine, name: 'spin' | 'counter'): number =>
    machine.body.moving[name]!.node.rotation.y;

  it('turns the rings of the Loom against each other', () => {
    const loom = build(MACHINES.loom);
    for (let i = 0; i < 30; i++) loom.pose(i * DT, DT);
    expect(turnOf(loom, 'spin')).toBeGreaterThan(0.2);
    expect(turnOf(loom, 'counter')).toBeCloseTo(-turnOf(loom, 'spin'), 9);
  });

  it('holds a turning piece where it is told', () => {
    const sentry = build(MACHINES.sentry);
    sentry.drive.turn = 1.2;
    for (let i = 0; i < 10; i++) sentry.pose(i * DT, DT);
    expect(turnOf(sentry, 'spin')).toBeCloseTo(1.2, 9);
  });

  it('gives a shield a skin that follows the body but flashes alone', () => {
    const { skin, shieldSkin } = new Part(MACHINES.bulwark.body, { decals: false });
    expect(shieldSkin).not.toBeNull();
    skin.opacity = 0.5;
    skin.selected = 1;
    expect(shieldSkin!.opacity).toBe(0.5);
    expect(shieldSkin!.selected).toBe(1);
    shieldSkin!.flash = 0.7;
    shieldSkin!.glow = 1;
    expect(skin.flash).toBe(0);
    expect(skin.glow).toBe(0);
    expect(new Part(MACHINES.husk.body, { decals: false }).shieldSkin).toBeNull();
  });
});

describe('wheels', () => {
  /** The pieces that roll, and what turns each to its course. */
  const wheelsOf = (machine: Machine) =>
    machine.root.children.slice(1).map((arm) => ({ arm, tyre: arm.children[0]! }));

  /** Drives a new Drover for a while, and says how far each wheel rolled a second. */
  const drive = (vx: number, vz: number, turning = 0) => {
    const drover = build(MACHINES.drover);
    const { motion } = drover;
    const rolled = wheelsOf(drover).map(() => 0);
    const seconds = 0.5;
    for (let i = 0; i < seconds * 60; i++) {
      Object.assign(motion, { vx, vz, yaw: motion.yaw + turning * DT });
      const before = wheelsOf(drover).map(({ tyre }) => tyre.rotation.x);
      drover.pose(i * DT, DT);
      wheelsOf(drover).forEach(({ tyre }, w) => {
        const by = tyre.rotation.x - before[w]!;
        rolled[w]! += Math.atan2(Math.sin(by), Math.cos(by)) / seconds;
      });
    }
    return { drover, rolled };
  };

  it('stand under the Drover in pairs, all of them on the floor', () => {
    const wheels = wheelsOf(build(MACHINES.drover));
    expect(wheels).toHaveLength(8);
    for (const { arm } of wheels) {
      const { min } = new Box3().setFromObject(arm, true);
      expect(Math.abs(min.y)).toBeLessThan(0.1);
    }
  });

  it('roll as far as the ground goes by, and back again', () => {
    const { radius } = MACHINES.drover.wheels!;
    for (const pace of [12, -12]) {
      for (const by of drive(0, pace).rolled) expect(by * radius).toBeCloseTo(pace, 4);
    }
  });

  it('turn toward the way it goes, no further than they can', () => {
    const { steer } = MACHINES.drover.wheels!;
    const { drover } = drive(3, 12);
    for (const { arm } of wheelsOf(drover)) {
      expect(arm.rotation.y).toBeCloseTo(Math.atan2(3, 12), 2);
    }
    for (const { arm } of wheelsOf(drive(12, 0).drover)) {
      expect(Math.abs(arm.rotation.y)).toBeCloseTo(steer, 2);
    }
  });

  it('roll against each other as it turns on the spot', () => {
    const { drover, rolled } = drive(0, 0, 3);
    wheelsOf(drover).forEach(({ arm }, i) => {
      expect(Math.sign(rolled[i]!)).toBe(arm.position.x > 0 ? -1 : 1);
    });
  });
});

describe('arms that stand differently', () => {
  const ahead = new Vector3();
  /** Where a machine's shots leave and which way, in the ground's directions, in one of its stances. */
  const muzzlesIn = (model: MachineModel, stance: number) => {
    const machine = new Machine(model, { decals: false });
    machine.motion.stance = stance;
    machine.land();
    machine.root.updateMatrixWorld(true);
    return machine.muzzles.map(({ node, at, direction }) => ({
      at: at.clone().applyMatrix4(node.matrixWorld),
      way: ahead.copy(direction).transformDirection(node.matrixWorld).clone(),
    }));
  };
  /** The ways it shoots, in degrees from ahead toward its left, each once. */
  const waysOf = (model: MachineModel, stance: number): number[] => [
    ...new Set(
      muzzlesIn(model, stance).map(
        ({ way }) => (Math.round((Math.atan2(way.x, way.z) * 180) / Math.PI) + 360) % 360,
      ),
    ),
  ];

  it('gives the Turnstile two, three and four arms in use, each straight out', () => {
    const { turnstile } = MACHINES;
    const inOrder = (stance: number) => waysOf(turnstile, stance).sort((a, b) => a - b);
    // As its streams leave it: over 180 degrees, 240 and 270.
    expect(inOrder(0)).toEqual([90, 270]);
    expect(inOrder(1)).toEqual([0, 120, 240]);
    expect(inOrder(2)).toEqual([45, 135, 225, 315]);
    // Its last phase is the last it has arms for.
    expect(waysOf(turnstile, 5)).toEqual(waysOf(turnstile, 2));
    for (const { at, way } of muzzlesIn(turnstile, 2)) {
      expect(way.y).toBeCloseTo(0, 5);
      // At the height of the bullets, and out at the edge of its circle.
      expect(at.y).toBeCloseTo(38 / UNIT, 0);
      expect(Math.hypot(at.x, at.z)).toBeGreaterThan(8);
    }
  });

  it('gives each of the Twain a gun and a blade, on opposite sides', () => {
    const [first, second] = bodiesOf('twain');
    for (const model of [first!, second!]) {
      expect(muzzlesIn(model, STANCES.blade)).toEqual([]);
      expect(muzzlesIn(model, STANCES.lunge)).toEqual([]);
      expect(waysOf(model, STANCES.gun)).toEqual([0]);
    }
    const [left] = muzzlesIn(first!, STANCES.gun);
    const [right] = muzzlesIn(second!, STANCES.gun);
    expect(left!.at.x).toBeGreaterThan(1);
    expect(right!.at.x).toBeCloseTo(-left!.at.x, 5);
  });

  it('flashes one barrel of every arm in use for each volley, and of a body one in all', () => {
    const machine = lastStance(MACHINES.turnstile);
    for (const volley of [0, 1, 2]) expect(machine.volley(volley)).toHaveLength(4);
    expect(machine.volley(1)).not.toEqual(machine.volley(0));
    expect(machine.volley(2)).toEqual(machine.volley(0));
    expect(build(MACHINES.gatekeeper).volley(7)).toHaveLength(1);
  });

  it('lights the lamps of those in use alone, and leaves the body dark', () => {
    const machine = build(MACHINES.turnstile);
    const lampsOf = () => machine.armSkins.map((skin) => skin.shownGlow > 0);
    expect(lampsOf()).toEqual([true, true, false, false]);
    machine.motion.stance = 1;
    machine.pose(0, DT);
    expect(lampsOf()).toEqual([true, true, true, false]);
    expect(machine.skin.shownGlow).toBe(0);
    // An attack that winds up lights them fully, but not one that is folded away.
    for (const skin of machine.armSkins) skin.glow = 1;
    expect(machine.armSkins.map(({ shownGlow }) => shownGlow)).toEqual([1, 1, 1, 0]);
    for (const skin of machine.armSkins) skin.glow = 0;
    expect(lampsOf()).toEqual([true, true, true, false]);
  });

  it('folds them out little by little', () => {
    const machine = build(MACHINES.turnstile);
    const front = machine.armSkins.length - 1;
    const tips: number[] = [];
    machine.motion.stance = 2;
    const { spin } = machine.body.moving;
    const arm = spin!.node.children.filter(({ rotation }) => rotation.order === 'YXZ')[front]!;
    for (let i = 0; i < 90; i++) {
      machine.pose(i * DT, DT);
      tips.push(-arm.rotation.x);
    }
    expect(tips[0]).toBeGreaterThan(1);
    expect(tips).toEqual([...tips].sort((a, b) => b - a));
    expect(tips.at(-1)).toBeCloseTo(0, 2);
  });
});

describe('a base in the floor', () => {
  it('stays as it is while what stands on it turns, sinks and tips', () => {
    const machine = build(MACHINES.turnstile);
    const { spin, shield } = machine.body.moving;
    const ring = machine.body.root;
    const stood = spin!.node.position.y;
    machine.motion.crouch = 1;
    machine.motion.leanForward = 0.1;
    machine.drive.turn = 1;
    machine.pose(1, DT);
    expect(ring.position.toArray()).toEqual([0, 0, 0]);
    expect(ring.rotation.y).toBe(0);
    expect(spin!.node.rotation.y).toBeCloseTo(1, 9);
    expect(spin!.node.position.y).toBeLessThan(stood);
    // The plate goes round with the drum, as its own piece with its own skin.
    expect(shield!.node.parent).toBe(spin!.node);
    expect(machine.body.shieldSkin).not.toBeNull();
  });

  it('still reaches no higher than a boss should with every arm out', () => {
    const { max } = new Box3().setFromObject(lastStance(MACHINES.turnstile).root, true);
    expect(max.y).toBeLessThan(11);
  });
});
