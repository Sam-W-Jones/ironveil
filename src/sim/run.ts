import type { Tuning } from '../config/tuning';
import type { RoomKind } from '../data/schemas';
import { isDown, mendPips } from './armour';
import type { MechStats } from './build';
import { endFall, isFallOver } from './bossFall';
import { arrivalAt, isLocked, sideAt, slamStep } from './doors';
import type { EnemyContext } from './enemies';
import { actionFor } from './interact';
import { growSectorMap, OPPOSITE, OUTWARD, type RoomId, type Side } from './map';
import type { PlayerInput } from './player';
import { dealPrizes, payElite, payPrize, prizeRng } from './prizes';
export { dropBossParts } from './bossFall';
import { openRefit } from './refit';
import { STREAM, streamRng } from './rng';
import { clearAllBullets, emptyRoom, holdStill, rebuildArena } from './room';
import { currentRoom, LONG_AGO, type Run, type RoomPhase, type Transition } from './runState';
import { clearFloor } from './salvage';
import { setOutOffers, useBench } from './salvageBay';
import { stepsIn } from './time';
import { fightOf } from './fights';
import { roomOf } from './turn';
import { createWaves, startWaves, stepWaves } from './waves';
import type { World } from './world';

/**
 * A run (plan, Phase 3): sectors of rooms, fights that lock their doors, a
 * salvage bay and a boss in each, and an end. The world's step calls in here
 * when it is a run. In the sandbox none of this runs.
 */

/** Starts the run: the first sector's map, and the mech at its start. */
export function beginRun(
  world: World,
  { seed, level, buildId }: Pick<Run, 'seed' | 'level' | 'buildId'>,
): void {
  const run: Run = {
    seed,
    level,
    buildId,
    sector: 0,
    map: { sectorId: '', rooms: [], cols: 0, rows: 0 },
    rooms: [],
    roomId: 0,
    phase: 'quiet',
    phaseAge: 0,
    cameBy: null,
    heldDoor: null,
    doorPush: 0,
    sinceEntry: 0,
    knockSide: null,
    knockAge: LONG_AGO,
    waves: createWaves(),
    fall: null,
    lift: null,
    transition: null,
    ended: null,
    stats: {
      steps: 0,
      roomsCleared: 0,
      kills: 0,
      partsFitted: 0,
      damageTaken: 0,
      grazes: 0,
      lastHit: null,
      slowest: 1,
    },
    loot: streamRng(seed, STREAM.loot, 0),
  };
  world.run = run;
  enterSector(world, run, 0);
}

/**
 * Runs whatever keeps the room waiting for one step: the dark between rooms,
 * or the run's end, after which nothing moves again. Returns whether it does.
 */
export function stepPause(world: World, run: Run): boolean {
  if (run.ended) return true;
  if (!run.transition) return false;
  stepTransition(world, run, run.transition);
  return true;
}

/**
 * Runs the room's fight for one step, after your bullets have hit. It starts
 * a moment after you arrive, and is won when its last enemy dies. Everything
 * in flight vanishes then, before it can hit you.
 */
export function stepFight(world: World, run: Run, context: EnemyContext, stats: MechStats): void {
  run.stats.steps += 1;
  run.stats.slowest = Math.min(run.stats.slowest, world.tuning.enemies.bulletSpeed);
  run.phaseAge += 1;
  stepLock(world, run);
  if (run.phase === 'arriving' && run.phaseAge >= stepsIn(world.tuning.run.fightDelayMs)) {
    startWaves(run.waves, fightOf(world, run));
    setPhase(run, 'fighting');
    world.tally.fightsBegun += 1;
  }
  if (run.phase !== 'fighting') return;
  // Until the boss has come apart the fight is not won, whatever is left in it.
  if (run.fall) {
    if (!isFallOver(world, run)) return;
    endFall(world, run, stats);
  }
  if (stepWaves(run.waves, world.spawner, world.enemies, context)) winFight(world, run, stats);
}

/**
 * Counts the time since you came in, and slams the doors of a room whose fight
 * is still to be won, once, a moment into it. They are locked from the step
 * you came in: this is only when they are seen and heard to be.
 */
function stepLock(world: World, run: Run): void {
  if (isLocked(run) && run.sinceEntry === slamStep(world.tuning.run)) {
    world.tally.doorSlams += 1;
  }
  run.sinceEntry += 1;
}

/** At the end of a step: leaves by a door the mech has walked into, or else does what E asks for. */
export function stepExits(world: World, run: Run, input: PlayerInput): void {
  const { player, arena, tuning } = world;
  run.knockAge = Math.min(run.knockAge + 1, LONG_AGO);
  if (isDown(player.armour)) return;
  const room = currentRoom(run);
  const side = sideAt(arena, room, player, tuning.run);
  if (side !== run.heldDoor || pushedThrough(run, input, tuning)) run.heldDoor = null;
  const to = side === null || run.heldDoor !== null ? undefined : room.doors[side];
  const locked = isLocked(run);
  if (to !== undefined && !locked) {
    world.tally.doorsOpened += 1;
    leave(world, run, to, side);
    return;
  }
  if (locked && side !== null && pushesOut(input, side)) knock(world, run, side);
  if (input.interact) act(world, run);
}

/** Whether the mech is being pushed against the wall that this door is in. */
const pushesOut = ({ moveX, moveY }: PlayerInput, side: Side): boolean =>
  moveX * OUTWARD[side].x + moveY * OUTWARD[side].y > 0.5;

/** A push at a locked door: heard and seen, but never more often than the tuning allows. */
function knock(world: World, run: Run, side: Side): void {
  if (run.knockAge < stepsIn(world.tuning.run.knockGapMs)) return;
  run.knockAge = 0;
  run.knockSide = side;
  world.tally.doorKnocks += 1;
}

/**
 * Whether you have pushed at the door that is held long enough to mean it.
 * Without this, one who stood against it as the fight ended would find it
 * open and be stopped by nothing they could see.
 */
function pushedThrough(run: Run, { moveX, moveY }: PlayerInput, tuning: Tuning): boolean {
  const { heldDoor } = run;
  const pushing =
    heldDoor !== null && moveX * OUTWARD[heldDoor].x + moveY * OUTWARD[heldDoor].y > 0.5;
  run.doorPush = pushing ? run.doorPush + 1 : 0;
  return run.doorPush > stepsIn(tuning.run.doorPushMs);
}

/** Ends the run. Everything stays as it is from here on, for the summary to be shown over. */
export function endRun(world: World, run: Run, how: 'won' | 'lost'): void {
  run.ended = how;
  holdStill(world);
}

/** What E does in a run: see interact.ts. */
function act(world: World, run: Run): void {
  switch (actionFor(world)) {
    case 'repair':
      return useBench(world, run);
    case 'refit':
      openRefit(world);
      return;
    case 'ride':
      world.tally.liftRides += 1;
      if (run.sector + 1 < world.content.sectors.length) leave(world, run, 0, null);
      else endRun(world, run, 'won');
  }
}

/** Sets off for another room: by a wall's door, or with null, by the lift. */
function leave(world: World, run: Run, to: RoomId, side: Side | null): void {
  run.transition = { age: 0, to, side, swapped: false };
  holdStill(world);
}

function stepTransition(world: World, run: Run, transition: Transition): void {
  const { darkOutMs, darkInMs } = world.tuning.run;
  const { side, to } = transition;
  transition.age += 1;
  if (!transition.swapped && transition.age >= stepsIn(darkOutMs)) {
    transition.swapped = true;
    if (side === null) {
      enterSector(world, run, run.sector + 1);
    } else {
      run.rooms[run.roomId].floor = [...world.floor.items];
      enterRoom(world, run, to, OPPOSITE[side]);
    }
  }
  // The doors slam while the room lights up, so the room's time runs through it.
  if (transition.swapped) stepLock(world, run);
  if (transition.swapped && transition.age >= stepsIn(darkOutMs) + stepsIn(darkInMs)) {
    run.transition = null;
  }
}

/**
 * Grows a sector's map and enters its start. The map has a generator of its
 * own, so how you fought in the sectors before never changes it.
 */
function enterSector(world: World, run: Run, index: number): void {
  const { content, tuning } = world;
  run.sector = index;
  run.loot = streamRng(run.seed, STREAM.loot, index);
  const rng = streamRng(run.seed, STREAM.map, index);
  const turns = streamRng(run.seed, STREAM.turns, index);
  const map = growSectorMap(rng, content.sectors[index], content, tuning.run, turns);
  run.map = dealPrizes(map, prizeRng(run.seed, index), tuning.prizes, index === 0);
  run.rooms = run.map.rooms.map(() => ({
    visited: false,
    cleared: false,
    floor: [],
    benchUsed: false,
    offers: [],
    crates: [],
  }));
  enterRoom(world, run, 0, null);
}

/**
 * Lays out a room and stands the mech in it: just inside the wall it came in
 * by, or where the lift sets it down. The mech is the same one, so its dash,
 * pulse, heat and damage carry on. What lay in the room is there again.
 */
function enterRoom(world: World, run: Run, id: RoomId, side: Side | null): void {
  run.roomId = id;
  const room = currentRoom(run);
  const state = run.rooms[id];
  world.room = roomOf(world.content, room);
  rebuildArena(world);
  emptyRoom(world);
  clearFloor(world.floor);
  world.floor.items.push(...state.floor);
  if (room.kind === 'bay' && !state.visited) setOutOffers(world, run);
  state.visited = true;
  standAt(world, side);
  run.cameBy = side;
  run.sinceEntry = 0;
  run.knockSide = null;
  run.knockAge = LONG_AGO;
  run.heldDoor = sideAt(world.arena, room, world.player, world.tuning.run);
  startWaves(run.waves, null);
  run.lift = state.cleared ? liftOf(world) : null;
  if (state.cleared) setPhase(run, 'cleared');
  else setPhase(run, room.encounterId === null ? 'quiet' : 'arriving');
}

function standAt({ player, arena, room, tuning }: World, side: Side | null): void {
  const at = side
    ? arrivalAt(arena, side, tuning.run.arriveInset)
    : { ...room.playerStart, aim: -Math.PI / 2 };
  player.x = at.x;
  player.y = at.y;
  player.prevX = at.x;
  player.prevY = at.y;
  player.aim = at.aim;
}

/** The fight is won: the doors open, and the room gives what a cleared room gives. */
function winFight(world: World, run: Run, stats: MechStats): void {
  const { player, tuning, tally } = world;
  const room = currentRoom(run);
  run.rooms[run.roomId].cleared = true;
  setPhase(run, 'cleared');
  startWaves(run.waves, null);
  clearAllBullets(world);
  const { clearPips, bossMendShare } = tuning.run;
  if (room.kind === 'boss') {
    mendPips(player.armour, Math.ceil(stats.armour.pips * bossMendShare), stats.armour);
  } else if ((run.stats.roomsCleared + 1) % world.threat.mendEvery === 0) {
    // Counted from the start of the run, this room and the boss rooms included.
    mendPips(player.armour, clearPips, stats.armour);
  }
  payForClear(world, run, stats);
  run.lift = liftOf(world);
  // A door you fought beside must not take you away the moment it opens.
  run.heldDoor = sideAt(world.arena, room, player, tuning.run);
  run.stats.roomsCleared += 1;
  tally.roomsCleared += 1;
}

/**
 * What winning a fight pays, where its last enemy fell: a plain fight its
 * prize, an elite room a choice of two parts. A boss pays its own.
 */
function payForClear(world: World, run: Run, stats: MechStats): void {
  const { dead, player } = world;
  const { kind } = currentRoom(run);
  const at = dead[dead.length - 1] ?? player;
  if (kind === 'elite') payElite(world, run, at);
  else if (kind === 'fight') payPrize(world, run, stats, at);
}

/** Where this room's lift is, or null in a room without one. The content check gives every boss room one. */
const liftOf = ({ room }: World): { x: number; y: number } | null => room.lift ?? null;

/**
 * Puts the mech straight into a room, for the debug panel and the tests, as if
 * by the lift: the `nth` of its kind in a sector, from 0, the easier fights
 * first. Returns whether there is one.
 */
export function visit(world: World, sector: number, kind: RoomKind, nth = 0): boolean {
  const { run } = world;
  if (!run || run.ended || !world.content.sectors[sector]) return false;
  if (sector !== run.sector) enterSector(world, run, sector);
  const room = run.map.rooms
    .filter((each) => each.kind === kind)
    .sort((a, b) => (a.grade ?? 0) - (b.grade ?? 0))[nth];
  if (!room) return false;
  if (room.id !== run.roomId) enterRoom(world, run, room.id, null);
  run.transition = null;
  return true;
}

function setPhase(run: Run, phase: RoomPhase): void {
  run.phase = phase;
  run.phaseAge = 0;
}
