import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import type { Mech } from '../../src/models/mech';
import type { GunPlace } from '../../src/models/motion';
import { placeOutlet } from '../../src/models/part';
import { barrelEnd } from '../../src/sim/mounts';
import type { Build } from '../../src/sim/build';
import { upgradedId } from '../../src/sim/madeParts';
import { statsOf, type World } from '../../src/sim/world';
import { createDashPose, poseDash } from '../../src/stage/dashPoses';
import { spaceOf } from '../../src/stage/fightStage';
import { turnBetween } from '../../src/stage/footwork';
import { seenAt, yawOf } from '../../src/stage/space';
import { GUN_SLOT, MODEL_SLOT } from '../../src/stage/wear';
import { show } from './stages';
import { dummy, strangeRoom } from './strangeFit';

/** How the body moves with parts that were made beside it: arms on its neck and over its back, blades, jumps, and a mech across the room. */

const [at, way, seen, ahead] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
const DEGREES = 180 / Math.PI;

/** Where a gun is seen to end, and how far the way it is seen to point is off `angle`, in degrees. */
function barrelOf(mech: Mech, place: GunPlace, world: World) {
  const { muzzles } = mech.partIn(MODEL_SLOT[GUN_SLOT[place]])!;
  mech.rig.root.updateMatrixWorld(true);
  seen.set(0, 0, 0);
  ahead.set(0, 0, 0);
  for (const muzzle of muzzles) {
    placeOutlet(muzzle, at, way);
    seen.add(at);
    ahead.add(way);
  }
  seen.divideScalar(muzzles.length);
  const space = spaceOf(world.tuning.stage);
  const end = seenAt(space, seen);
  const past = seenAt(space, at.copy(seen).addScaledVector(ahead.normalize(), 50));
  const points = Math.atan2(past.y - end.y, past.x - end.x);
  const { shotAngle } = world.player.weapon.guns[GUN_SLOT[place]];
  return { ...end, high: seen.y, off: Math.abs(turnBetween(shotAngle, points)) * DEGREES };
}

/** Runs about with the trigger held, and calls `each` after every step. */
function about(world: World, steps: number, each: (mech: Mech, i: number) => void) {
  world.invulnerable = true;
  const stage = show(world);
  const { player } = world;
  const charges = Object.values(player.build).includes('charge-lance');
  for (let i = 0; i < steps; i++) {
    const aim = Math.sin(i / 40) * 3;
    // A lance goes off as it is let go.
    const fire = !charges || i % 50 < 40;
    const aimAt = { x: player.x + Math.cos(aim) * 260, y: player.y + Math.sin(aim) * 260 };
    const moveX = [1, 0, -1, 0][Math.floor(i / 25) % 4]!;
    const moveY = [0, 1, 0, -1][Math.floor(i / 25) % 4]!;
    stage.play(1, { moveX, moveY, aimAt, fire, dash: i % 90 === 60 });
    each(stage.mech.shown!, i);
  }
  return stage;
}

/** Where a shot of the arm at `place` starts, in the room. */
function startOf(world: World, place: GunPlace) {
  const slot = GUN_SLOT[place];
  const { player, tuning } = world;
  const { shotAngle } = player.weapon.guns[slot];
  return barrelEnd(player, slot, statsOf(world).guns[slot]!, shotAngle, tuning.arms);
}

describe('an arm that is not on an arm', () => {
  const OPEN: Partial<Build> = {
    core: 'open-frame',
    leftArm: 'autocannon',
    rightArm: 'autocannon',
  };

  it.each(['autocannon', 'scattergun', 'echo-carbine', 'missile-pod', 'charge-lance'])(
    'points along its shots and is by their line, on the neck and over the back: %s',
    (gun) => {
      const world = strangeRoom({ ...OPEN, head: gun, back: gun });
      const shots = { neck: 0, rack: 0 };
      const beside = { neck: 0, rack: 0 };
      const was = { neck: 0, rack: 0 };
      about(world, 420, (mech, i) => {
        for (const place of ['neck', 'rack'] as const) {
          const count = world.tally.armShots[GUN_SLOT[place]];
          const fired = count > was[place];
          was[place] = count;
          if (!fired || i < 20) continue;
          const barrel = barrelOf(mech, place, world);
          expect(barrel.off, `${place} at ${i}`).toBeLessThan(1);
          const from = startOf(world, place);
          const { shotAngle } = world.player.weapon.guns[GUN_SLOT[place]];
          const [dx, dy] = [barrel.x - from.x, barrel.y - from.y];
          shots[place] += 1;
          beside[place] += Math.abs(dy * Math.cos(shotAngle) - dx * Math.sin(shotAngle));
        }
      });
      for (const place of ['neck', 'rack'] as const) {
        expect(shots[place]).toBeGreaterThan(3);
        // The same as is asked of a gun on a shoulder: see stage-gun-hold.test.ts.
        expect(beside[place] / shots[place]).toBeLessThan(11);
      }
    },
  );

  it('looks where a head would when it has nothing to do', () => {
    const world = strangeRoom({ ...OPEN, head: 'autocannon', back: null });
    const stage = show(world);
    const aimAt = { x: world.player.x, y: world.player.y + 200 };
    stage.play(90, { aimAt });
    barrelOf(stage.mech.shown!, 'neck', world);
    const space = spaceOf(world.tuning.stage);
    const facing = Math.atan2(ahead.x, ahead.z);
    expect(Math.abs(turnBetween(facing, yawOf(space, world.player.aim)))).toBeLessThan(0.8);
  });
});

describe('a blade', () => {
  it.each([
    'arc-blade',
    'wrecking-ball',
    'rip-saw',
    'pile-driver',
    'shock-maul',
    'bulwark-shield',
    'borrowed-hand',
  ])('is swung by its arm alone: %s is held on no line, and kicks nothing', (id) => {
    const world = strangeRoom({ leftArm: id });
    dummy(world, 380, 450);
    let furthest = 0;
    about(world, 200, (mech) => {
      const { body } = mech.rig.motion;
      expect(body.arms.left.hold).toBe(0);
      expect(body.arms.left.level).toBe(0);
      furthest = Math.max(furthest, Math.abs(body.arms.left.thrust));
    });
    expect(furthest).toBeLessThan(0.05);
  });
});

describe('a mech off its hitbox', () => {
  it('holds its guns as much higher as a lift has it, and still along its aim', () => {
    const back = upgradedId('vector-jets', 'updraft');
    const world = strangeRoom({ leftArm: 'autocannon', rightArm: 'scattergun', back });
    const stage = show(world);
    const aimAt = { x: 700, y: 450 };
    const highOf = (place: GunPlace) => barrelOf(stage.mech.shown!, place, world).high;
    stage.play(40, { aimAt });
    stage.play(20, { aimAt, fire: true });
    const was = { left: highOf('left'), right: highOf('right') };
    stage.play(1, { aimAt, fire: true, ability: true });
    stage.play(25, { aimAt, fire: true });
    const { height } = stage.mech;
    expect(height).toBeGreaterThan(40);
    expect(highOf('left') - was.left).toBeCloseTo(height, -1);
    expect(highOf('right') - was.right).toBeCloseTo(height, -1);
    expect(barrelOf(stage.mech.shown!, 'left', world).off).toBeLessThan(3);
  });

  it('is at rest where it has changed places, whatever threw it about before', () => {
    const world = strangeRoom({ leftArm: 'autocannon', back: 'exchange' });
    const enemy = dummy(world, 800, 450);
    const stage = show(world);
    const { player } = world;
    const aimAt = { x: 800, y: 450 };
    stage.play(8, { aimAt, moveY: 1 });
    const leans = () => {
      const { tipForward, tipSide } = stage.mech.shown!.rig.motion.body;
      return Math.hypot(tipForward, tipSide);
    };
    expect(leans()).toBeGreaterThan(0.2);
    for (let i = 0; i < 30 && player.x < 700; i++) stage.play(1, { aimAt, ability: i === 0 });
    expect(player.x).toBeGreaterThan(700);
    expect(enemy.x).toBeLessThan(400);
    expect(leans()).toBeLessThan(0.05);
  });

  it('goes up in a jump by the jump alone, with its feet drawn up for as long as that takes', () => {
    const { dashPose, body } = defaultTuning();
    const [usual, jump] = [createDashPose(), createDashPose()];
    const dash = { carriage: 'leap', dashTime: 0.5 } as const;
    for (const age of [0.05, 0.15, 0.25]) {
      poseDash(usual, dash, age, { dashPose, body });
      poseDash(jump, { ...dash, jumps: true }, age, { dashPose, body });
      expect(usual.rise).toBeGreaterThan(0);
      expect(jump.rise).toBe(0);
    }
    poseDash(jump, { ...dash, jumps: true }, 0.4, { dashPose, body });
    expect(jump.on).toBe(true);
    expect(jump.tuck).toBeGreaterThan(0.5);
  });
});

describe('a mech across the room', () => {
  it('faces where it points itself, whichever way yours does', () => {
    const world = strangeRoom({
      leftArm: 'autocannon',
      rightArm: 'scattergun',
      back: 'opposite-number',
    });
    const stage = show(world);
    const [double] = world.player.strange.doubles;
    // Between the two, so that they face each other.
    const aimAt = { x: (world.player.x + (double?.x ?? 900)) / 2, y: 450 };
    stage.play(120, { aimAt, fire: true });
    const across = stage.strange.root.children.at(-1)!.children[0]!;
    const yours = stage.mech.shown!.rig.root;
    const space = spaceOf(world.tuning.stage);
    const other = world.player.strange.doubles[0]!;
    // Its hips may stand a little across its aim, as yours do.
    const offOf = (yaw: number, aim: number) => Math.abs(turnBetween(yaw, yawOf(space, aim)));
    expect(offOf(yours.rotation.y, world.player.aim)).toBeLessThan(0.9);
    expect(offOf(across.rotation.y, other.aim)).toBeLessThan(0.9);
    expect(Math.abs(turnBetween(yours.rotation.y, across.rotation.y))).toBeGreaterThan(1);
  });
});
