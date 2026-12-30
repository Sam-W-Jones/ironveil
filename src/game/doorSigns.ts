import type { Tuning } from '../config/tuning';
import type { Point } from '../data/schemas';
import { doorZones, type DoorZone } from '../sim/doors';
import { OUTWARD, type Side } from '../sim/map';
import { darkness, type Run } from '../sim/runState';
import { STEP_MS } from '../sim/time';
import type { World } from '../sim/world';
import type { StageView } from '../stage/space';
import { clearSpot, type Box } from './hudLayout';
import { viewPoint } from './hudNotes';
import { BAY_PARTS_ONLY, SIGN_WORDS, signOf, type SignId } from './signs';

/**
 * The signs at the doors (plan, Phase 8): what lies behind each way on, worked
 * out free of Phaser so that it can be tested. Each stands beside its door,
 * or, while that is outside the view, at the view's edge toward it. The HUD
 * draws them, so that they keep their size, stay sharp, and can keep clear of
 * the rest of it.
 */
export interface DoorSign {
  readonly side: Side;
  readonly sign: SignId;
  readonly word: string;
  readonly line: string;
  /** The middle of its plate in the view's pixels, on the wall and in line with its door. */
  readonly x: number;
  readonly y: number;
  /** How far along the wall it steps, to leave the way out clear: none while the door is outside the view. */
  readonly aside: number;
  /** Its door's strip of floor in the view, which no sign may cover, once all of it can be seen. */
  readonly door: Box | null;
  /** The plate's size. */
  readonly width: number;
  readonly height: number;
  /** The way to its door, in radians, while that is outside the view. Null once you can see it. */
  readonly toward: number | null;
  /** How strongly its words show, from 0 to 1: they come as you near the door. */
  readonly near: number;
}

/**
 * How strongly the signs show, from 0 to 1. Not at all while a room's fight is
 * on its way or its doors are locked, so that a fight stays clear.
 */
export function signsShown(world: World, look: Tuning['runHud']): number {
  const { run, refit, tuning } = world;
  if (!run || refit || run.ended) return 0;
  if (run.phase !== 'cleared' && run.phase !== 'quiet') return 0;
  const risen = look.fadeInMs > 0 ? (run.phaseAge * STEP_MS) / look.fadeInMs : 1;
  return Math.min(1, risen) * (1 - darkness(run, tuning.run));
}

/** The sign at each of the room's doors, whether or not they show now. A door to a fight of no known prize has none. */
export function doorSigns(world: World, view: StageView, tuning: Tuning): DoorSign[] {
  const { run, player } = world;
  if (!run) return [];
  const { runHud: look } = tuning;
  return doorZones(world).flatMap((door) => {
    const room = run.map.rooms[door.to]!;
    const sign = signOf(room, run.rooms[door.to]);
    if (!sign) return [];
    const words = SIGN_WORDS[sign];
    const scale = look.signScale * (sign === 'been' ? look.signBeenShare : 1);
    const size = { width: look.roomWidth * scale, height: look.roomHeight * scale };
    return {
      side: door.side,
      sign,
      word: words.word.toUpperCase(),
      line: lineOf(world, run, door.to, sign, words.line),
      ...standAt(door, view, size, tuning),
      ...size,
      near: nearness(distance(player, door), look.signReach),
    };
  });
}

/** What a sign says of its room: for one you have been in, what is still there. */
function lineOf({ threat }: World, run: Run, id: number, sign: SignId, line: string): string {
  if (sign === 'been') return leftIn(run, id) ?? line;
  if (sign !== 'bay') return line;
  const state = run.rooms[id];
  const all = threat.benchMendsPips;
  const both = all ? line : BAY_PARTS_ONLY;
  if (!state?.visited) return both;
  // A bay you have taken a part from, or repaired in, is only half what it was.
  const offers = state.floor.some(({ offer }) => offer);
  if (offers && !state.benchUsed) return both;
  if (offers) return 'Parts on offer';
  return all ? 'Repairs everything' : 'Repairs parts';
}

/** What is still in a room you have been in, or null for nothing. */
function leftIn(run: Run, id: number): string | null {
  const parts = run.rooms[id]?.floor.length ?? 0;
  const lift = run.map.rooms[id]?.kind === 'boss';
  const lying = parts > 0 ? `${parts} ${parts === 1 ? 'part' : 'parts'} on the floor` : null;
  if (!lift) return lying;
  return lying ? `The lift, and ${lying}` : 'The lift';
}

/** How far a point is from a door's strip of floor. */
function distance({ x, y }: Point, { rect }: DoorZone): number {
  const dx = Math.max(rect.x - x, 0, x - rect.x - rect.w);
  const dy = Math.max(rect.y - y, 0, y - rect.y - rect.h);
  return Math.hypot(dx, dy);
}

/** 1 within two thirds of `reach`, easing to 0 at it. */
function nearness(away: number, reach: number): number {
  const share = Math.min(1, Math.max(0, (reach - away) / Math.max(1, reach / 3)));
  return share * share * (3 - 2 * share);
}

/**
 * Where a sign stands: on the wall its door is in, or at the view's edge
 * toward it while that is outside the view. As the door comes into view it
 * steps aside along the wall, so that it never covers the way out, nor your
 * mech in it.
 */
function standAt(
  { side, rect }: DoorZone,
  view: StageView,
  size: { readonly width: number; readonly height: number },
  { runHud: look }: Tuning,
): Pick<DoorSign, 'x' | 'y' | 'aside' | 'door' | 'toward'> {
  const { width, height, zoom } = view;
  const door = viewPoint(view, { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 });
  const out = OUTWARD[side];
  const inX = look.signInset + size.width / 2;
  const inY = look.signInset + size.height / 2;
  const x = Math.min(Math.max(door.x + out.x * rect.w * zoom, inX), width - inX);
  const y = Math.min(Math.max(door.y + out.y * rect.h * zoom, inY), height - inY);
  // How far outside the view the middle of the door is.
  const gone = Math.max(-door.x, door.x - width, -door.y, door.y - height);
  const alongX = out.x === 0;
  // From its middle being in view to all of it being so.
  const seen = Math.min(1, Math.max(0, -gone / (((alongX ? rect.h : rect.w) * zoom) / 2)));
  const [across, down] = [(rect.w / 2) * zoom, (rect.h / 2) * zoom];
  const strip: Box = {
    left: door.x - across,
    right: door.x + across,
    top: door.y - down,
    bottom: door.y + down,
  };
  const half = ((alongX ? rect.w : rect.h) * zoom + (alongX ? size.width : size.height)) / 2;
  return {
    x,
    y,
    aside: seen * (half + look.signGap),
    door: seen === 1 ? strip : null,
    toward: gone > 0 ? Math.atan2(door.y - y, door.x - x) : null,
  };
}

/** The room your mech takes in the view, which no sign may cover: it is drawn about twice as wide as its body. */
export function mechBox({ player }: World, view: StageView, tuning: Tuning): Box {
  const { x, y } = viewPoint(view, player);
  const reach = tuning.player.bodyRadius * 2 * view.zoom;
  return { left: x - reach, right: x + reach, top: y - reach, bottom: y + reach };
}

/** Where a sign and its words end up. */
export interface PlacedSign {
  /** The middle of its plate. */
  readonly x: number;
  readonly y: number;
  /** The side of the plate its words are on: 1 for the right, -1 for the left. */
  readonly words: 1 | -1;
  /** All the room it takes, its arrow and its words included while they show. */
  readonly box: Box;
}

/**
 * Finds a place for every sign, given the size of each one's words, that is
 * clear of the `obstacles`, of the doors and of the other signs: as near as there is to
 * where it belongs. One on a side wall steps up along it with its words toward
 * the room, and one on the others steps right, or left where there is less in the way.
 */
export function placeSigns(
  signs: readonly DoorSign[],
  words: readonly { readonly width: number; readonly height: number }[],
  obstacles: readonly Box[],
  { runHud: look, view }: Tuning,
): PlacedSign[] {
  const taken = [...obstacles, ...signs.flatMap(({ door }) => door ?? [])];
  return signs.map((sign, i) => {
    const { side, x, y, aside, width, height, near, toward } = sign;
    const text = words[i]!;
    const wide = near > 0 ? look.signGap * 2 + text.width : 0;
    const high = Math.max(height, near > 0 ? text.height : 0);
    const ways: readonly (1 | -1)[] = side === 'west' ? [1] : side === 'east' ? [-1] : [1, -1];
    const along = side === 'north' || side === 'south';
    // The arrow is outside the plate, toward the door, in the space kept at the view's edge.
    const tip = toward === null ? 0 : look.signArrow * 1.5;
    const [tipX, tipY] = [Math.cos(toward ?? 0) * tip, Math.sin(toward ?? 0) * tip];
    const spare = {
      left: Math.max(0, -tipX),
      right: Math.max(0, tipX),
      top: Math.max(0, -tipY),
      bottom: Math.max(0, tipY),
    };
    const inside: Box = {
      left: look.signInset - spare.left,
      right: view.width - look.signInset + spare.right,
      top: look.signInset - spare.top,
      bottom: view.height - look.signInset + spare.bottom,
    };
    let best: PlacedSign | null = null;
    let least = Infinity;
    for (const way of ways) {
      const at = along ? { x: x + way * aside, y } : { x, y: y - aside };
      const wanted: Box = {
        left: at.x - width / 2 - (way < 0 ? wide : 0) - spare.left,
        right: at.x + width / 2 + (way > 0 ? wide : 0) + spare.right,
        top: at.y - high / 2 - spare.top,
        bottom: at.y + high / 2 + spare.bottom,
      };
      const box = clearSpot(wanted, taken, inside, look.signGap / 2);
      const [dx, dy] = [box.left - wanted.left, box.top - wanted.top];
      const moved = Math.hypot(dx, dy);
      // The right is as good as the left, and the same one is kept where they tie.
      if (moved < least - 0.5) {
        least = moved;
        best = { x: at.x + dx, y: at.y + dy, words: way, box };
      }
    }
    taken.push(best!.box);
    return best!;
  });
}
