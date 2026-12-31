import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { loadBuiltInContent } from '../../src/data/content';
import { LoosePart } from '../../src/models/loosePart';
import { Mech } from '../../src/models/mech';
import { DEFAULT_BUILD_ID, type Build, type SlotName } from '../../src/sim/build';
import type { PartDef } from '../../src/data/schemas';
import { looseOf } from '../../src/stage/salvageActors';
import { wearOf } from '../../src/stage/wear';
import { noteMarks, show } from './stages';
import { dummy, strangeRoom } from './strangeFit';

/** What the strange parts look like, on the mech and in the room. None of it needs a graphics card. */

const content = loadBuiltInContent();
const start = content.builds.get(DEFAULT_BUILD_ID)!.slots;
const strange = [...content.parts.values()].filter((part) => part.strange);
/** A mark is on something when it is this near, in pixels. */
const REACH = 1e-6;

const slotOf = ({ slot }: PartDef): SlotName => (slot === 'arm' ? 'leftArm' : slot);
const built = (part: PartDef): Mech =>
  new Mech(wearOf({ ...start, [slotOf(part)]: part.id }, content), { decals: false });

/** Every corner of what a mech is made of, as one line of numbers: two mechs that look alike have the same. */
function outline(mech: Mech): string {
  const parts: string[] = [];
  mech.pose(0, 0);
  mech.rig.root.updateMatrixWorld(true);
  mech.rig.root.traverse((node) => {
    const mesh = node as { isMesh?: boolean; geometry?: { uuid: string } };
    if (!mesh.isMesh) return;
    const { elements } = node.matrixWorld;
    parts.push(`${mesh.geometry!.uuid} ${elements.map((n) => n.toFixed(3)).join(' ')}`);
  });
  return parts.sort().join('\n');
}

describe('a strange part on the mech', () => {
  it.each(strange.map((part) => [part.id, part] as const))(
    '%s gives it an outline that no other part gives',
    (_id, part) => {
      const mine = outline(built(part));
      const others = [...content.parts.values()].filter(
        ({ id, slot }) => slot === part.slot && id !== part.id && !id.includes('+'),
      );
      expect(others.length).toBeGreaterThan(3);
      for (const other of others) expect(outline(built(other)), other.id).not.toBe(mine);
    },
    60_000,
  );

  it('moves on the floor and in the codex as it does on the mech', () => {
    const loose = new LoosePart(looseOf(content.parts.get('held-breath')!), { decals: false });
    const turns = (): number[] => {
      const all: number[] = [];
      loose.root.traverse(({ rotation }) => all.push(rotation.z));
      return all;
    };
    const before = turns();
    loose.animate(0.2, 0.2, 1);
    expect(turns()).not.toEqual(before);
  });

  it('stands the guns of an open frame where its head and back would be', () => {
    const build: Build = {
      ...start,
      core: 'open-frame',
      rightArm: 'scattergun',
      head: 'autocannon',
      back: 'autocannon',
    };
    const mech = new Mech(wearOf(build, content), { decals: false });
    const arms = (['left', 'right', 'head', 'back'] as const).map((slot) => mech.partIn(slot));
    expect(arms).not.toContain(null);
    expect(new Set(arms).size).toBe(4);
  });
});

describe('a strange part in the room', () => {
  it('draws the mech across the room where the simulation has it, until its part is gone', () => {
    const world = strangeRoom({ back: 'opposite-number' });
    const stage = show(world);
    stage.play(20, { moveX: 1 });
    const [double] = world.player.strange.doubles;
    const { x, y } = double;
    expect(Math.hypot(x - world.player.x, y - world.player.y)).toBeGreaterThan(100);
    const laid = noteMarks(stage.marks);
    stage.draw();
    const near = laid.filter((mark) => Math.hypot(mark.x - x, mark.y - y) < REACH);
    // A ring round it, and in the middle the spot that can be hit, as on you.
    expect(near.map(({ kind }) => kind)).toContain('circle');
    expect(stage.strange.root.children[1].children).toHaveLength(1);
    world.player.build.back = null;
    stage.play(2);
    expect(stage.strange.root.children[1].children).toHaveLength(0);
  });

  it('draws the hand where it is, and not on the arm as well', () => {
    const world = strangeRoom({ leftArm: 'borrowed-hand' });
    const stage = show(world);
    dummy(world, 700, 300);
    stage.play(5, { aimAt: { x: 700, y: 300 } });
    const hands = stage.strange.root.children[0];
    expect(hands.children).toHaveLength(1);
    const rest = new Vector3().copy(hands.children[0].position);
    stage.play(9, { aimAt: { x: 700, y: 300 }, fire: true });
    expect(hands.children[0].position.distanceTo(rest)).toBeGreaterThan(5);
  });

  it('lays nothing at all with none fitted', () => {
    const world = strangeRoom({ leftArm: 'autocannon' });
    const stage = show(world);
    dummy(world, 700, 450);
    const laid = noteMarks(stage.marks);
    const count = (): number => {
      laid.length = 0;
      stage.draw();
      return laid.length;
    };
    stage.play(30, { aimAt: { x: 700, y: 450 }, fire: true });
    const all = count();
    stage.strange.draw = () => {};
    expect(count()).toBe(all);
  });
});
