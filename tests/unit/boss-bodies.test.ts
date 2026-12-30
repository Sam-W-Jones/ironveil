import { Box3, Mesh, Vector3, type Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { tuning } from '../../src/config/tuning';
import { loadBuiltInContent, type Content } from '../../src/data/content';
import type { EnemyDef } from '../../src/data/schemas';
import { createEnemy, type Enemy } from '../../src/sim/enemies';
import { createPair, isSecond } from '../../src/sim/pair';
import { visit } from '../../src/sim/run';
import { stepsIn } from '../../src/sim/time';
import { createWorld, type World } from '../../src/sim/world';
import { placeOutlet } from '../../src/models/part';
import { makeBody, sizeBody, type EnemyBody, type Standing } from '../../src/stage/enemyBody';
import { spaceOf } from '../../src/stage/fightStage';
import type { Moment } from '../../src/stage/moment';
import { seenAt } from '../../src/stage/space';
import { isPair, STANCES, stanceOf, standingAt } from '../../src/stage/stances';
import { show } from './stages';

/**
 * What the second bosses' bodies do that no other does (plan, Phase 10): one
 * sheds its plate, and one is two. Each is put on a boss that is in the game,
 * so that this holds whatever their own fights become.
 */

const DT = 1 / 60;
const FALL = stepsIn(tuning.run.bossFallMs);

/** A boss that is in the game, drawn as another machine. */
const wearing = (content: Content, machine: 'drover' | 'turnstile' | 'twain'): EnemyDef => {
  const def = content.enemies.get('gatekeeper')!;
  return { ...def, id: machine, model: { ...def.model, machine } as EnemyDef['model'] };
};

const heightOf = (root: Object3D): number => new Box3().setFromObject(root, true).max.y;
const meshesOf = (root: Object3D): Mesh[] => {
  const meshes: Mesh[] = [];
  root.traverseVisible((node) => {
    if (node instanceof Mesh) meshes.push(node);
  });
  return meshes;
};

describe('the plate of the Turnstile', () => {
  const content = loadBuiltInContent();
  const still: Standing = { x: 30, z: 20, yaw: 0, aim: 0, rooted: true, crouch: 0, stance: 0 };
  const { walk } = tuning;
  const lies = walk.plateFallMs + walk.plateLieMs;
  const gone = lies + walk.plateBurnMs;

  /** Stands one facing `aim`, and gives a way to go on for so many milliseconds in a stance. */
  const stand = (aim = 0) => {
    const body = makeBody(wearing(content, 'turnstile'), content, { decals: false });
    body.land({ ...still, aim, yaw: aim });
    const whole = meshesOf(body.root).length;
    let time = 0;
    let shed = 0;
    const go = (ms: number, stance: number): void => {
      for (let i = 0; i < stepsIn(ms); i++) {
        body.pose({ ...still, aim, yaw: aim, stance }, (time += DT), DT, walk);
        if (body.shed) shed += 1;
      }
    };
    return { body, go, whole, shed: () => shed };
  };
  /** The plate, which hangs on the machine itself once it is off the drum. */
  const looseOf = ({ root }: EnemyBody): Object3D | undefined => root.children[1];

  it('holds until the last phase, and lets go once', () => {
    const { body, go, whole, shed } = stand();
    go(500, 0);
    go(500, 1);
    expect(shed()).toBe(0);
    expect(looseOf(body)).toBeUndefined();
    go(200, 2);
    expect(shed()).toBe(1);
    expect(looseOf(body)).toBeDefined();
    expect(meshesOf(body.root)).toHaveLength(whole);
  });

  it('falls outward onto its face, the way it was turned, and burns away', () => {
    for (const aim of [0, 2]) {
      const { body, go, whole } = stand(aim);
      go(lies - 100, 2);
      const plate = looseOf(body)!;
      const box = new Box3().setFromObject(plate, true);
      // Down on the floor, with its curved ends in the air, no higher than the burn goes.
      expect(box.min.y).toBeGreaterThan(-0.4);
      expect(box.max.y).toBeLessThan(6);
      const [x, z] = [plate.position.x, plate.position.z];
      expect(Math.atan2(x, z)).toBeCloseTo(aim, 1);
      expect(Math.hypot(x, z)).toBeGreaterThan(8);
      go(gone - lies + 300, 2);
      expect(looseOf(body)).toBeUndefined();
      expect(meshesOf(body.root)).toHaveLength(whole - 1);
    }
  });

  it('is on again for the next, and long gone from one that is in its last phase', () => {
    const { body, go, whole, shed } = stand();
    go(gone + 300, 2);
    body.land(still);
    expect(meshesOf(body.root)).toHaveLength(whole);
    expect(shed()).toBe(1);
    body.land({ ...still, stance: 2 });
    expect(meshesOf(body.root)).toHaveLength(whole - 1);
  });
});

describe('the two of the Twain', () => {
  /** A boss's room with a pair in it, seen once. */
  const pairUp = () => {
    const content = loadBuiltInContent();
    const def = wearing(content, 'twain');
    (content.enemies as Map<string, EnemyDef>).set(def.id, def);
    const world: World = createWorld({
      seed: 5,
      tuning: structuredClone(tuning),
      content,
      mode: 'run',
    });
    visit(world, 2, 'boss');
    world.enemies.length = 0;
    const { width, height } = world.arena;
    const shared = createPair(900);
    const pair = [-1, 1].map((side, i) => {
      const at = { x: width / 2 + side * 120, y: height * 0.35 };
      const enemy = createEnemy(900 + i, def, at, 1, world.rng, { pair: shared });
      enemy.age = 10_000;
      return enemy;
    });
    world.enemies.push(...pair);
    world.tick = 100;
    const stage = show(world);
    stage.draw();
    return { world, def, pair, stage };
  };
  const bodiesOf = (stage: ReturnType<typeof show>): Object3D[] =>
    stage.enemies.root.children.filter((node) => meshesOf(node).length > 0);
  const geometryOf = (body: Object3D) => meshesOf(body)[0]!.geometry;

  it('wears a body for each, the second for the one that came later', () => {
    const { stage, pair, world } = pairUp();
    expect(pair.map((enemy) => isSecond(enemy))).toEqual([false, true]);
    const [first, second] = bodiesOf(stage);
    expect(geometryOf(first!)).not.toBe(geometryOf(second!));
    // Whichever way round they are listed, and it stays so.
    world.enemies.reverse();
    stage.draw();
    expect(bodiesOf(stage).map(geometryOf)).toEqual([geometryOf(first!), geometryOf(second!)]);
  });

  it('wears a light of its own, as the sector it is in is nearly dark', () => {
    const { model } = loadBuiltInContent().enemies.get('twain')!;
    expect(model.lit[0]!.strength).toBeGreaterThanOrEqual(1);
  });

  it('is a pair of its own kind alone', () => {
    const content = loadBuiltInContent();
    expect(isPair(wearing(content, 'twain'))).toBe(true);
    expect(isPair(wearing(content, 'drover'))).toBe(false);
    expect(isPair(content.enemies.get('paragon')!)).toBe(false);
  });

  it('comes apart in both places at once, into no more pieces than one boss', () => {
    const { world, pair, stage, def } = pairUp();
    const alone = heightOf(stage.enemies.root);
    world.enemies.length = 0;
    const [{ x, y, facing }] = pair as [Enemy, Enemy];
    for (let age = 0; age <= FALL * 2; age++) {
      world.tick = 101 + age;
      world.run!.fall = age <= FALL ? { enemyId: def.id, x, y, facing, age } : null;
      stage.draw();
      if (age === 0) expect(heightOf(stage.enemies.root)).toBeCloseTo(alone, 0);
    }
    const { pieces, loose, share } = stage.enemies.wreck()!;
    expect(loose).toBe(pieces);
    expect(share).toBe(1);
    expect(pieces).toBeGreaterThan(20);
    expect(pieces).toBeLessThanOrEqual(tuning.fall.pieces * 1.5);
    // Neither burns like the rest, and there is a wreck where each of them stood.
    expect(stage.enemies.bursts()).toEqual([]);
    const places = meshesOf(stage.enemies.root).map((mesh) => new Box3().setFromObject(mesh).min.x);
    for (const { x: at } of pair) {
      expect(places.filter((px) => Math.abs(px - at) < 90).length).toBeGreaterThan(8);
    }
  });

  it('has out the blade or the gun by which one comes close, and what it is about to use', () => {
    const { pair } = pairUp();
    const [enemy, other] = pair as [Enemy, Enemy];
    const { blade, gun, lunge } = STANCES;
    const fire = enemy.def.attacks.find(({ kind }) => kind === 'fire')!;
    expect(pair.map(stanceOf)).toEqual([blade, gun]);
    enemy.pair!.firstNear = false;
    expect(pair.map(stanceOf)).toEqual([gun, blade]);
    other.attack = fire;
    expect(stanceOf(other)).toBe(gun);
    enemy.warning = { kind: 'lane', share: 0.2 } as Enemy['warning'];
    expect(stanceOf(enemy)).toBe(blade);
    enemy.warning = null;
    enemy.charge = {} as Enemy['charge'];
    expect(stanceOf(enemy)).toBe(lunge);
    enemy.charge = null;
    expect(stanceOf(enemy)).toBe(gun);
  });
});

describe('the arms of a boss that is one machine', () => {
  it('go by its phase', () => {
    const content = loadBuiltInContent();
    const world = createWorld({ seed: 1, tuning: structuredClone(tuning), content, mode: 'run' });
    const enemy = createEnemy(1, wearing(content, 'turnstile'), { x: 1, y: 1 }, 1, world.rng);
    for (const phase of [0, 1, 2]) {
      enemy.phase = phase;
      expect(stanceOf(enemy)).toBe(phase);
    }
    const other = createEnemy(2, content.enemies.get('gatekeeper')!, { x: 1, y: 1 }, 1, world.rng);
    other.phase = 2;
    expect(stanceOf(other)).toBe(0);
  });
});

describe('a boss that is fixed to the floor, and fires all round it', () => {
  const content = loadBuiltInContent();
  const def = content.enemies.get('turnstile')!;
  const moment = { space: spaceOf(tuning.stage) } as Moment;
  const TURN = Math.PI * 2;
  const unit = tuning.stage.modelScale * def.model.scale;
  /** The degrees between two ways. */
  const apart = (a: number, b: number): number =>
    (Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) * 360) / TURN;

  it.each([0, 1, 2])(
    'points an arm down each of its streams, whichever way it is turned: phase %i',
    (phase) => {
      const attacks = phase ? def.phases[phase - 1]!.attacks : def.attacks;
      const first = attacks.find(({ kind }) => kind === 'fire') as { patternId: string };
      const { bulletsPerVolley: streams, spreadDeg } = content.patterns.get(first.patternId)!;
      const body = makeBody(def, content, { decals: false });
      const [muzzle, out] = [new Vector3(), new Vector3()];
      for (let turned = 0.2; turned < TURN; turned += 0.7) {
        const standing = standingAt(def, 300, 200, turned, unit, moment);
        for (let i = 0; i < stepsIn(2000); i++) {
          body.pose({ ...standing, stance: phase }, i * DT, DT, tuning.walk);
        }
        sizeBody(body, unit);
        body.root.updateMatrixWorld(true);
        const ways = body.muzzles(0).map((outlet) => {
          placeOutlet(outlet, muzzle, out);
          const { x, y } = seenAt(moment.space, muzzle);
          // As high as the bullets, or it would be seen beside them.
          expect(Math.abs(muzzle.y - moment.space.plane)).toBeLessThan(5);
          return Math.atan2(y - 200, x - 300);
        });
        for (let i = 0; i < streams; i++) {
          const stream = turned + ((i / (streams - 1) - 0.5) * spreadDeg * Math.PI) / 180;
          // Each of an arm's two barrels lies a little to one side.
          expect(Math.min(...ways.map((way) => apart(way, stream)))).toBeLessThan(6);
        }
      }
    },
  );
});
