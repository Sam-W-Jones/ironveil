import { Box3, Mesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { MACHINE_IDS, type MachineId } from '../../src/data/modelIds';
import { bake } from '../../src/models/bake';
import { Footfalls } from '../../src/models/footfalls';
import { Kit } from '../../src/models/kit';
import { Machine, type MachineLegs, type MachineModel } from '../../src/models/machine';
import { MACHINES } from '../../src/models/machines';
import { Part } from '../../src/models/part';
import { quadLegs } from '../../src/models/quadLegs';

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
  // Stand-ins, as large as what they are drawn as.
  drover: 46,
  turnstile: 44,
  twain: 46,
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

describe('the enemies', () => {
  it.each(MACHINE_IDS)('%s has a model of finite geometry, within its budget', (id) => {
    let triangles = 0;
    for (const { geometry } of meshesOf(build(MACHINES[id]))) {
      for (const name of ['position', 'normal', 'shade']) {
        const { array } = geometry.getAttribute(name);
        expect(array.length).toBeGreaterThan(0);
        expect(array.every((n) => Number.isFinite(n))).toBe(true);
      }
      triangles += geometry.getAttribute('position').count / 3;
    }
    expect(triangles).toBeLessThan(BOSSES.includes(id) ? 41_000 : 17_000);
    if (id === 'gnat') expect(triangles).toBeLessThan(3_000);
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
    if (MACHINES[id].legs) {
      expect(min.y).toBeGreaterThan(-0.15);
      expect(min.y).toBeLessThan(0.15);
    } else {
      expect(min.y).toBeGreaterThan(1);
    }
  });

  it.each(MACHINE_IDS)('%s has somewhere to shoot from', (id) => {
    expect(build(MACHINES[id]).body.muzzles.length).toBeGreaterThan(0);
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
