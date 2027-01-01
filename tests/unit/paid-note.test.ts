import { describe, expect, it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import type { PrizeId } from '../../src/data/schemas';
import { PaidNote } from '../../src/game/paidNote';
import { dropPart, placeOffer } from '../../src/sim/salvage';
import type { World } from '../../src/sim/world';
import { goTo, makeRun, roomOf, startFight } from './runWorlds';

const look = defaultTuning().runHud;
const MS = 1000 / 60;

/** A fight for `prize`, a frame of it already seen. `win` ends it as `pay` says, and gives what the note then says. */
function fightFor(prize: PrizeId | null) {
  const { world, run } = makeRun(3);
  goTo(world, roomOf(run, 'fight')!);
  startFight(world);
  // Whatever the map says it pays, for this test it is this.
  const rooms = run.map.rooms.map((room) => (room.id === run.roomId ? { ...room, prize } : room));
  run.map = { ...run.map, rooms };
  const note = new PaidNote();
  const next = (ms = MS) => note.update(world, ms, look, defaultTuning().words)?.text ?? '';
  expect(next()).toBe('');
  const win = (pay: () => void = () => {}): string => {
    pay();
    run.phase = 'cleared';
    next();
    // Its first frame has only begun to rise.
    return next(defaultTuning().words.fadeInMs);
  };
  return { world, run, note, next, win };
}

const drop = (world: World, partId: string): void =>
  void dropPart(world.floor, partId, world.player, false, world.tuning.salvage);

describe('what a won room paid', () => {
  it('is named by its sign and its part, for a while', () => {
    const { world, next, win } = fightFor('arms');
    expect(win(() => drop(world, 'scattergun'))).toBe('ARMS: Scattergun');
    expect(next(look.paidMs / 2)).toBe('ARMS: Scattergun');
    expect(next(look.paidMs / 2)).toBe('');
    expect(next()).toBe('');
  });

  it('is both parts of a cache', () => {
    const { world, win } = fightFor('cache');
    const pay = () => ['scattergun', 'sprint-legs'].forEach((id) => drop(world, id));
    expect(win(pay)).toBe('CACHE: Scattergun and Sprint legs');
  });

  it('is not what the last enemy dropped, nor a part that lay there before', () => {
    const { world, next, win } = fightFor('frame');
    drop(world, 'quad-legs');
    next();
    const pay = () => ['scattergun', 'sprint-legs'].forEach((id) => drop(world, id));
    expect(win(pay)).toBe('FRAME: Sprint legs');
  });

  it('says what a repair mended', () => {
    const offline = fightFor('repair');
    const { armour } = offline.world.player;
    armour.offline.leftArm = true;
    armour.lost = 3;
    offline.next();
    const pay = () => {
      armour.offline.leftArm = false;
      armour.lost = 1;
    };
    expect(offline.win(pay)).toBe('REPAIR: left arm working again, 2 pips mended');

    const whole = fightFor('repair');
    whole.world.player.armour.lost = 1;
    whole.next();
    expect(whole.win(() => (whole.world.player.armour.lost = 0))).toBe('REPAIR: armour full');
    expect(fightFor('repair').win()).toBe('REPAIR: nothing to mend');
  });

  it('says how much scrap there was, and not what you had', () => {
    const { run, next, win } = fightFor('scrap');
    run.scrap = 3;
    next();
    expect(win(() => (run.scrap += 5))).toBe('SCRAP: 5');
  });

  it('says nothing of a room with no prize: an elite room lays out a choice, which has a line of its own', () => {
    const { world, win } = fightFor(null);
    expect(win(() => placeOffer(world.floor, 'quad-legs', world.player))).toBe('');
  });

  it('says nothing of a room won before it was looked at, and stops as you leave', () => {
    const { world, run, win, next } = fightFor('arms');
    expect(win(() => drop(world, 'scattergun'))).not.toBe('');
    expect(new PaidNote().update(world, MS, look, defaultTuning().words)).toBeNull();
    run.roomId = 0;
    expect(next()).toBe('');
  });
});
