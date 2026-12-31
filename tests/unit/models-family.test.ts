import { Box3, Vector3 } from 'three';
import { describe, expect, it, test } from 'vitest';
import { loadBuiltInContent } from '../../src/data/content';
import { FAMILY_IDS } from '../../src/models/familyForms';
import { Mech } from '../../src/models/mech';
import { Part, partShapes, type PartModel } from '../../src/models/part';
import { PART_FORMS } from '../../src/models/partForms';
import { wearOf } from '../../src/stage/wear';

/** The forms of the heads and back parts for a kind of arm. Node has no font for their lettering. */

const build = (id: (typeof FAMILY_IDS)[number]): Part =>
  new Part(PART_FORMS[id].model, { decals: false });

const positions = (model: PartModel): Float32Array[] => {
  const { main, subs } = partShapes(model);
  return [main, ...subs.map((sub) => sub.shape)].map(
    (shape) => shape.geometry.getAttribute('position').array as Float32Array,
  );
};

const sizeOf = (id: (typeof FAMILY_IDS)[number]): Vector3 =>
  new Box3().setFromObject(build(id).root).getSize(new Vector3());

describe('the forms of the heads and back parts for a kind of arm', () => {
  test.each(FAMILY_IDS)('%s bakes finite geometry, the same twice', (id) => {
    const { model } = PART_FORMS[id];
    const first = positions(model);
    for (const array of first) {
      expect(array.length).toBeGreaterThan(0);
      expect(array.every(Number.isFinite)).toBe(true);
    }
    const again = positions({ seeds: model.seeds, form: model.form });
    again.forEach((array, i) => expect(Array.from(array)).toEqual(Array.from(first[i] ?? [])));
  });

  test.each(FAMILY_IDS)('%s has the moving pieces it says, and nozzles if it is a back', (id) => {
    const part = build(id);
    const { moving, mount } = PART_FORMS[id];
    expect(Object.keys(part.moving).sort()).toEqual([...moving].sort());
    expect(part.nozzles.length > 0).toBe(mount === 'back');
  });

  it('are each a shape of their own to look at', () => {
    const sizes = FAMILY_IDS.map((id) =>
      sizeOf(id)
        .toArray()
        .map((side) => side.toFixed(1))
        .join(' '),
    );
    expect(new Set(sizes).size).toBe(FAMILY_IDS.length);
  });

  it('give a rack a cell for each two of its rounds, half of them on each side', () => {
    const { muzzles } = build('missile-rack');
    const rack = loadBuiltInContent().parts.get('missile-rack')!;
    if (rack.slot !== 'back' || rack.behaviour !== 'rack') throw new Error('no rack');
    expect(muzzles).toHaveLength(rack.rounds);
    const part = build('missile-rack');
    part.root.updateMatrixWorld(true);
    const at = new Vector3();
    const sides = part.muzzles.map((cell) => Math.sign(cell.node.localToWorld(at.copy(cell.at)).x));
    expect(new Set(sides.slice(0, rack.rounds / 2)).size).toBe(1);
    expect(new Set(sides.slice(rack.rounds / 2)).size).toBe(1);
    expect(sides[0]).not.toBe(sides.at(-1));
  });

  it('hang where they should on a mech', () => {
    const content = loadBuiltInContent();
    const { slots } = content.builds.get('start')!;
    const build = { ...slots, head: 'laser-sight', back: 'missile-rack' };
    const mech = new Mech(wearOf(build, content), { shadow: false, decals: false });
    mech.pose(0, 0);
    mech.rig.root.updateMatrixWorld(true);
    const middle = (part: Part | null): Vector3 =>
      new Box3().setFromObject(part!.root).getCenter(new Vector3());
    const [head, back] = [middle(mech.partIn('head')), middle(mech.partIn('back'))];
    expect(head.y).toBeGreaterThan(8);
    expect(back.z).toBeLessThan(head.z);
    mech.dispose();
  });
});
