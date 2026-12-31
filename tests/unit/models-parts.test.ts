import { Box3, Vector3 } from 'three';
import { describe, expect, test } from 'vitest';
import { loadBuiltInContent } from '../../src/data/content';
import { animateParts } from '../../src/models/motion';
import { Part, partShapes, type PartModel } from '../../src/models/part';
import { PART_FORMS, PART_IDS, REFERENCE_IDS, type PartId } from '../../src/models/partForms';

/** Node has no font to draw lettering with, so the parts go without it. */
const build = (id: PartId): Part => new Part(PART_FORMS[id].model, { decals: false });

const positions = (model: PartModel): Float32Array[] => {
  const { main, subs } = partShapes(model);
  return [main, ...subs.map((sub) => sub.shape)].map(
    (shape) => shape.geometry.getAttribute('position').array as Float32Array,
  );
};

const GRIPS = ['leftGrip', 'rightGrip'];
/** The reference page's own fifteen, and those made since. */
const REFERENCE = REFERENCE_IDS;
/** Weapons that let nothing fly out of a barrel. */
const NO_MUZZLE = ['arc-blade', 'bulwark-shield', 'wrecking-ball', 'rip-saw', 'shock-maul'];

describe('part forms', () => {
  test('the strange ones come last, after the others made since the reference', () => {
    const strange = new Set<string>();
    for (const { strange: odd, model } of loadBuiltInContent().parts.values())
      if (odd && 'form' in model) strange.add(model.form);
    expect(strange.size).toBeGreaterThan(0);
    expect(new Set(PART_IDS.slice(-strange.size))).toEqual(strange);
  });

  test('the reference has fifteen, each with a name, a mount and one tier of three', () => {
    expect(new Set(PART_IDS).size).toBe(PART_IDS.length);
    for (const mount of ['back', 'leftShoulder', 'rightShoulder', 'leftGrip', 'rightGrip']) {
      const tiers = REFERENCE.filter((id) => PART_FORMS[id].mount === mount).map(
        (id) => PART_FORMS[id].tier,
      );
      expect(tiers).toEqual([0, 1, 2]);
    }
  });

  test.each(PART_IDS)('%s bakes finite, non-empty geometry', (id) => {
    const arrays = positions(PART_FORMS[id].model);
    expect(arrays.length).toBeGreaterThan(0);
    expect(arrays[0]?.length).toBeGreaterThan(0);
    for (const array of arrays)
      for (const value of array) expect(Number.isFinite(value)).toBe(true);
    const box = new Box3().setFromObject(build(id).root);
    expect(box.getSize(new Vector3()).length()).toBeGreaterThan(0.5);
  });

  test.each(PART_IDS)('%s bakes the same geometry twice', (id) => {
    const { seeds, form } = PART_FORMS[id].model;
    const first = positions(PART_FORMS[id].model);
    const again = positions({ seeds, form });
    expect(again).toHaveLength(first.length);
    again.forEach((array, i) => expect(Array.from(array)).toEqual(Array.from(first[i] ?? [])));
  });

  test.each(PART_IDS)('%s has the moving pieces it says', (id) => {
    expect(Object.keys(build(id).moving).sort()).toEqual([...PART_FORMS[id].moving].sort());
  });

  test('every weapon that fires has a muzzle', () => {
    for (const id of PART_IDS) {
      const info = PART_FORMS[id];
      if (!GRIPS.includes(info.mount) || NO_MUZZLE.includes(id)) continue;
      expect(build(id).muzzles.length, id).toBeGreaterThan(0);
    }
  });

  test('every back part has nozzles, and nothing else does', () => {
    for (const id of PART_IDS) {
      const { length } = build(id).nozzles;
      if (PART_FORMS[id].mount === 'back') expect(length, id).toBeGreaterThan(0);
      else expect(length, id).toBe(0);
    }
  });

  test('only weapons are carried, and a droopy one is lifted to the hand', () => {
    for (const id of PART_IDS) {
      const { carry, fitted, mount } = PART_FORMS[id];
      expect(carry !== undefined, id).toBe(GRIPS.includes(mount));
      if (carry) expect(fitted[1], id).toBe(carry.droop > 0.3 ? 0.42 : 0);
    }
  });
});

describe('animateParts', () => {
  const pose = (part: Part): number[] =>
    Object.values(part.moving).flatMap(({ node }) => [
      ...node.position.toArray(),
      node.rotation.x,
      node.rotation.y,
      node.rotation.z,
    ]);

  const animated = PART_IDS.filter((id) => PART_FORMS[id].moving.length > 0);

  test.each(animated)('%s moves while awake, and stays put while still', (id) => {
    const part = build(id);
    // The first call settles it: a dish is drawn turned, and pans about straight ahead.
    animateParts(part, 0, 0.1, 1, { still: true });
    const rest = pose(part);
    for (let i = 1; i <= 10; i++) animateParts(part, i / 10, 0.1, 1, { still: true });
    expect(pose(part)).toEqual(rest);
    for (let i = 1; i <= 10; i++) animateParts(part, i / 10, 0.1, 1);
    expect(pose(part)).not.toEqual(rest);
  });

  test('a sensor head turns a little under a radian in a second', () => {
    const mast = build('sensor-mast');
    for (let i = 1; i <= 10; i++) animateParts(mast, i / 10, 0.1, 1);
    expect(mast.moving.spin?.node.rotation.y).toBeCloseTo(0.9, 9);
  });

  test('turns the barrels, and not while still', () => {
    const cannon = build('rotary-cannon');
    const barrels = cannon.moving.barrels;
    animateParts(cannon, 1, 0.1, 1, { still: true });
    expect(barrels?.node.rotation.z).toBe(0);
    for (let i = 0; i < 20; i++) animateParts(cannon, i / 10, 0.1, 1);
    const idle = barrels?.node.rotation.z ?? 0;
    expect(idle).toBeGreaterThan(0);
    for (let i = 0; i < 20; i++) animateParts(cannon, 2 + i / 10, 0.1, 1, { fast: true });
    expect((barrels?.node.rotation.z ?? 0) - idle).toBeGreaterThan(10);
  });

  test('a drone bobs about its rest height and an aiming piece comes back to rest', () => {
    const drone = build('spotter-drone');
    const float = drone.moving.float;
    animateParts(drone, 1, 0.016, 0);
    expect(Math.abs((float?.node.position.y ?? 0) - (float?.restPosition.y ?? 0))).toBeLessThan(
      0.08,
    );
    const pod = build('missile-pod');
    const aim = pod.moving.aim;
    for (let i = 0; i < 120; i++) animateParts(pod, 0, 0.05, 0, { raise: -0.4 });
    expect(aim?.node.rotation.x).toBeCloseTo((aim?.restRotation.x ?? 0) - 0.4, 3);
    for (let i = 0; i < 120; i++) animateParts(pod, 0, 0.05, 0);
    expect(aim?.node.rotation.x).toBeCloseTo(aim?.restRotation.x ?? 0, 3);
  });
});
