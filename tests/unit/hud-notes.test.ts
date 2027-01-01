import { describe, expect, it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import {
  bossCard,
  fade,
  footLine,
  nearPart,
  OfflineNotes,
  SectorNote,
  TraitTags,
  viewPoint,
} from '../../src/game/hudNotes';
import { wordMs } from '../../src/ui/wordsRule';
import { createEnemy } from '../../src/sim/enemies';
import { visit } from '../../src/sim/run';
import { dropPart, placeOffer } from '../../src/sim/salvage';
import { stepsIn } from '../../src/sim/time';
import { spaceOf } from '../../src/stage/fightStage';
import { place, seenAt } from '../../src/stage/space';
import { goTo, makeRun, roomOf, stand, startFight, win } from './runWorlds';

const tuning = defaultTuning();
const { words, runHud: look } = tuning;

const SWIFT_MS = wordMs('SWIFT', words);

describe('the card of a boss that is waking', () => {
  function atBoss() {
    const { world, run } = makeRun(1);
    goTo(world, roomOf(run, 'boss')!);
    startFight(world);
    return { world, run };
  }

  it('names it while it warms up, with how far through it is, and goes once it is awake', () => {
    const { world } = atBoss();
    const boss = world.enemies.find((enemy) => enemy.def.rank === 'boss')!;
    const warm = stepsIn(world.tuning.enemies.bossWarmupMs);
    boss.age = 0;
    expect(bossCard(world, words)).toMatchObject({ name: boss.def.name.toUpperCase(), share: 0 });
    boss.age = warm / 2;
    expect(bossCard(world, words)!.share).toBeCloseTo(0.5, 9);
    // Its time is the longer of its waking and the reading of its name.
    const total = Math.max(
      world.tuning.enemies.bossWarmupMs,
      wordMs(boss.def.name.toUpperCase(), words),
    );
    expect(bossCard(world, words)!.left).toBeCloseTo(
      total - world.tuning.enemies.bossWarmupMs / 2,
      6,
    );
    // Awake, it stays for as long as its name takes to read, and then goes.
    boss.age = warm;
    expect(bossCard(world, words)).toMatchObject({ share: 1 });
    boss.age = stepsIn(wordMs(boss.def.name.toUpperCase(), words));
    expect(bossCard(world, words)).toBeNull();
  });

  it('is there for no one else, and not in the sandbox', () => {
    const { world, run } = makeRun(1);
    goTo(world, roomOf(run, 'fight')!);
    startFight(world);
    expect(world.enemies.length).toBeGreaterThan(0);
    expect(bossCard(world, words)).toBeNull();
  });
});

describe('the name of the sector', () => {
  it('is up from when you come to it, and waits while anything holds the world', () => {
    const { run } = makeRun(1);
    const note = new SectorNote();
    // Behind the launch and the landing, for longer than it stays.
    for (let i = 0; i < 100; i++) expect(note.update(run, true, words.floorMs * 10)).toBe(0);
    expect(note.update(run, false, 16)).toBe(16);
    expect(note.update(run, true, 500)).toBe(16);
    expect(note.update(run, false, 16)).toBe(32);
  });

  it('is up again in the next sector once the dark is over, and in another run', () => {
    const { world, run } = makeRun(1);
    const note = new SectorNote();
    note.update(run, false, 16);
    note.update(run, false, words.floorMs * 10);
    visit(world, 1, 'start');
    run.transition = { age: 0, to: 0, side: null, swapped: true };
    expect(note.update(run, false, 16)).toBe(0);
    expect(note.update(run, false, 16)).toBe(0);
    run.transition = null;
    expect(note.update(run, false, 16)).toBe(16);
    expect(note.update(makeRun(1).run, false, 16)).toBe(0);
  });
});

describe('fading', () => {
  it('rises over its first moments and falls over its last', () => {
    expect(fade(0, 1000, 300, 700)).toBe(0);
    expect(fade(150, 850, 300, 700)).toBeCloseTo(0.5, 9);
    expect(fade(500, 500, 300, 700)).toBeCloseTo(500 / 700, 9);
    expect(fade(900, 100, 300, 700)).toBeCloseTo(100 / 700, 9);
    expect(fade(10, 10, 0, 0)).toBe(1);
  });
});

describe('the name of an elite trait', () => {
  function elite() {
    const { world } = makeRun(1);
    const trait = world.content.elites.get('swift')!;
    const husk = world.content.enemies.get('husk')!;
    const make = (id: number, withTrait: boolean) =>
      createEnemy(id, husk, { x: 100, y: 100 }, 0, world.rng, { traits: withTrait ? [trait] : [] });
    return { make, trait };
  }

  it('shows by the elite for the time it is set to, and never again', () => {
    const { make } = elite();
    const tags = new TraitTags();
    const plain = make(1, false);
    const swift = make(2, true);
    const enemies = [plain, swift];
    const first = tags.update(enemies, 16, words);
    expect(first.map(({ enemy, text }) => [enemy.id, text])).toEqual([[2, 'SWIFT']]);
    expect(tags.update(enemies, SWIFT_MS / 2, words)).toHaveLength(1);
    expect(tags.update(enemies, SWIFT_MS, words)).toHaveLength(0);
    expect(tags.update(enemies, 16, words)).toHaveLength(0);
  });

  it('follows each elite that comes, and drops one that has gone', () => {
    const { make } = elite();
    const tags = new TraitTags();
    const [a, b] = [make(1, true), make(2, true)];
    expect(tags.update([a], 16, words)).toHaveLength(1);
    expect(tags.update([a, b], 16, words)).toHaveLength(2);
    expect(tags.update([b], 16, words)).toHaveLength(1);
  });

  it('fades in and out, and is full strength between', () => {
    const { make } = elite();
    const tags = new TraitTags();
    const e = make(1, true);
    expect(tags.update([e], 16, words)[0]!.alpha).toBeLessThan(0.2);
    expect(tags.update([e], SWIFT_MS / 2, words)[0]!.alpha).toBe(1);
    expect(tags.update([e], SWIFT_MS / 2 - 200, words)[0]!.alpha).toBeLessThan(0.5);
  });
});

describe('a part going offline', () => {
  it('is named by its slot for a while, in the order it went, and not for a part already offline', () => {
    const { world } = makeRun(1);
    const { armour } = world.player;
    armour.offline.core = true;
    const notes = new OfflineNotes();
    expect(notes.update(world, 16, words)).toEqual([]);
    armour.offline.legs = true;
    expect(notes.update(world, 16, words).map(({ text }) => text)).toEqual(['LEGS OFFLINE']);
    armour.offline.leftArm = true;
    expect(notes.update(world, 16, words).map(({ text }) => text)).toEqual([
      'LEFT ARM OFFLINE',
      'LEGS OFFLINE',
    ]);
    // The first goes after its time, the later one stays.
    expect(
      notes.update(world, wordMs('LEGS OFFLINE', words) - 20, words).map(({ slot }) => slot),
    ).toEqual(['leftArm']);
    expect(notes.update(world, wordMs('LEFT ARM OFFLINE', words), words)).toEqual([]);
  });

  it('names no empty slot, and goes with a repair', () => {
    const { world } = makeRun(1);
    const { armour, build } = world.player;
    const notes = new OfflineNotes();
    notes.update(world, 16, words);
    build.head = null;
    armour.offline.head = true;
    expect(notes.update(world, 16, words)).toEqual([]);
    armour.offline.back = true;
    expect(notes.update(world, 16, words)).toHaveLength(build.back === null ? 0 : 1);
    armour.offline.back = false;
    expect(notes.update(world, 16, words)).toEqual([]);
  });

  it('starts afresh with a new mech', () => {
    const { world } = makeRun(1);
    const notes = new OfflineNotes();
    notes.update(world, 16, words);
    world.player.armour.offline.legs = true;
    expect(notes.update(world, 16, words)).toHaveLength(1);
    world.player = { ...world.player, armour: structuredClone(world.player.armour) };
    world.player.armour.offline.core = true;
    expect(notes.update(world, 16, words)).toEqual([]);
  });
});

describe('the part nearest you on the floor', () => {
  it('shows its name and its tier, once you are within reach, and only the nearest', () => {
    const { world } = makeRun(1);
    const { salvage } = world.tuning;
    stand(world, 300, 300);
    expect(nearPart(world, look.partReach)).toBeNull();
    dropPart(world.floor, 'quad-legs', { x: 300 + look.partReach + 5, y: 300 }, false, salvage);
    expect(nearPart(world, look.partReach)).toBeNull();
    dropPart(world.floor, 'quad-legs', { x: 300 + look.partReach - 5, y: 300 }, false, salvage);
    dropPart(world.floor, 'biped-legs', { x: 300 + 30, y: 300 }, false, salvage);
    expect(nearPart(world, look.partReach)).toMatchObject({ name: 'Biped legs', tier: 'CIVIL' });
    const tiers = new Set<string>();
    for (const part of world.content.parts.values()) {
      world.floor.items.length = 0;
      dropPart(world.floor, part.id, { x: 300, y: 300 }, false, salvage);
      tiers.add(nearPart(world, look.partReach)!.tier);
    }
    expect([...tiers].sort()).toEqual(['CIVIL', 'MILITARY', 'PROTOTYPE', 'VEIL-TOUCHED']);
  });

  it('stands under the whole of the ring, whose shape shows the tier', () => {
    const { stage, salvage } = tuning;
    const space = spaceOf(stage);
    const reach = salvage.ringRadius * salvage.looseRing;
    // The ring lies on the floor, which is lower down the screen than the part's place in the room.
    const foot = place({ x: 0, y: 0, z: 0 }, space, 0, 0, 0);
    foot.z += reach;
    expect(look.partDrop).toBeGreaterThan(seenAt(space, foot).y);
  });
});

describe('the line over the prompt', () => {
  it('counts what a salvage bay really offers', () => {
    const { world, run } = makeRun(1);
    goTo(world, roomOf(run, 'bay')!);
    const offered = world.floor.items.filter(({ offer }) => offer).length;
    expect(offered).toBeGreaterThan(0);
    const words = ['', 'TAKE THE PART ON OFFER', 'TAKE ONE OF TWO', 'TAKE ONE OF THREE'];
    expect(footLine(world)).toBe(words[offered]);
    world.floor.items.length = 0;
    for (let i = 0; i < 3; i++) placeOffer(world.floor, 'quad-legs', { x: 1, y: 1 });
    expect(footLine(world)).toBe('TAKE ONE OF THREE');
    world.floor.items.pop();
    expect(footLine(world)).toBe('TAKE ONE OF TWO');
    world.floor.items.pop();
    expect(footLine(world)).toBe('TAKE THE PART ON OFFER');
    world.floor.items.pop();
    expect(footLine(world)).toBe('');
  });

  it('warns at the lift of the parts it leaves on the floor', () => {
    const { world, run } = makeRun(1);
    goTo(world, roomOf(run, 'boss')!);
    win(world);
    const lift = run.lift!;
    world.floor.items.length = 0;
    stand(world, lift.x, lift.y);
    expect(footLine(world)).toBe('');
    const { salvage } = world.tuning;
    dropPart(world.floor, 'quad-legs', { x: 10, y: 10 }, false, salvage);
    expect(footLine(world)).toBe('1 part on the floor will be left behind');
    dropPart(world.floor, 'biped-legs', { x: 20, y: 10 }, false, salvage);
    expect(footLine(world)).toBe('2 parts on the floor will be left behind');
    stand(world, lift.x + world.tuning.run.liftRadius + 20, lift.y);
    expect(footLine(world)).toBe('');
  });

  it('is nowhere in the sandbox', () => {
    const { world } = makeRun(1);
    world.run = null;
    placeOffer(world.floor, 'quad-legs', { x: 1, y: 1 });
    expect(footLine(world)).toBe('');
  });
});

describe('a point of the room in the view', () => {
  it('is where the camera puts it', () => {
    const view = { x: 500, y: 400, width: 960, height: 540, zoom: 1.5 };
    expect(viewPoint(view, { x: 500, y: 400 })).toEqual({ x: 480, y: 270 });
    expect(viewPoint(view, { x: 520, y: 380 })).toEqual({ x: 510, y: 240 });
  });
});
