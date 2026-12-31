import { describe, expect, it } from 'vitest';
import { defaultTuning, type Tuning } from '../../src/config/tuning';
import type { PrizeId, RoomKind } from '../../src/data/schemas';
import {
  doorSigns,
  mechBox,
  placeSigns,
  signsShown,
  type DoorSign,
} from '../../src/game/doorSigns';
import {
  blockBox,
  clearSpot,
  footBox,
  footX,
  HUD_ROWS,
  mapBox,
  type Box,
} from '../../src/game/hudLayout';
import { viewPoint } from '../../src/game/hudNotes';
import { mapPicture } from '../../src/game/runMap';
import { applySettings } from '../../src/save/applySettings';
import { HUD_SIZES } from '../../src/save/settings';
import { doorZones } from '../../src/sim/doors';
import { NO_TURN, SIDES, type MapRoom, type Side } from '../../src/sim/map';
import { openRefit } from '../../src/sim/refit';
import { dropPart } from '../../src/sim/salvage';
import type { RoomState } from '../../src/sim/runState';
import type { World } from '../../src/sim/world';
import type { StageView } from '../../src/stage/space';
import {
  goTo,
  leaveBy,
  makeRun,
  press,
  roomOf,
  stand,
  standInDoor,
  startFight,
  win,
} from './runWorlds';
import { widthOf } from './textWidth';

interface Behind {
  readonly kind?: RoomKind;
  readonly prize?: PrizeId;
  readonly state?: Partial<RoomState>;
}

/** A won room with a door in every wall, and a room of the kind given behind each. */
function crossroads(behind: Partial<Record<Side, Behind>> = {}, width = 1500, height = 900) {
  const { world, run } = makeRun(1);
  const room = (id: number, over: Partial<MapRoom>): MapRoom => ({
    ...{
      id,
      kind: 'fight',
      x: 2,
      y: 2,
      templateId: '',
      turn: NO_TURN,
      encounterId: null,
      grade: 1,
    },
    ...{ prize: 'arms', doors: {}, ...over },
  });
  const steps = { north: [0, -1], south: [0, 1], west: [-1, 0], east: [1, 0] } as const;
  const doors = Object.fromEntries(SIDES.map((side, i) => [side, i + 1]));
  const rooms = [room(0, { doors, prize: null, kind: 'start' })];
  SIDES.forEach((side, i) => {
    const { kind = 'fight', prize = 'arms' } = behind[side] ?? {};
    const [x, y] = [2 + steps[side][0], 2 + steps[side][1]];
    rooms.push(room(i + 1, { x, y, kind, prize: kind === 'fight' ? prize : null }));
  });
  run.map = { sectorId: '', rooms, cols: 5, rows: 5 };
  run.rooms = [{}, ...SIDES.map((side) => behind[side]?.state ?? {})].map((state) => ({
    ...{
      visited: false,
      cleared: false,
      floor: [],
      heaps: [],
      assayed: false,
      benchUsed: false,
      offers: [],
      crates: [],
      ...state,
    },
  }));
  run.roomId = 0;
  run.rooms[0]!.visited = true;
  run.phase = 'cleared';
  run.phaseAge = 1000;
  run.transition = null;
  const floor = { x: 24, y: 24, w: width - 48, h: height - 48 };
  world.arena = { ...world.arena, width, height, floor };
  stand(world, width / 2, height / 2);
  return { world, run };
}

/** What the camera shows: the mech in the middle, and never past the room's edges. */
function viewOf({ player, arena }: World, { view }: Tuning): StageView {
  const hold = (at: number, size: number, room: number): number =>
    Math.min(Math.max(at, size / 2), room - size / 2);
  const x = hold(player.x, view.width, arena.width);
  const y = hold(player.y, view.height, arena.height);
  return { x, y, width: view.width, height: view.height, zoom: 1 };
}

const signsOf = (world: World, tuning = world.tuning): Partial<Record<Side, DoorSign>> =>
  Object.fromEntries(
    doorSigns(world, viewOf(world, tuning), tuning).map((sign) => [sign.side, sign]),
  );

const meets = (a: Box, b: Box): boolean =>
  a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

describe('when the signs at the doors show', () => {
  const { runHud: look } = defaultTuning();

  it('shows them in a room without a fight, hides them for one, and brings them up once it is won', () => {
    const { world, run } = makeRun(4);
    expect(signsShown(world, look)).toBe(0);
    for (let i = 0; i < 60; i++) press(world);
    expect(signsShown(world, look), 'the start room').toBe(1);
    goTo(world, roomOf(run, 'fight')!);
    expect(run.phase).toBe('arriving');
    expect(signsShown(world, look), 'a fight on its way').toBe(0);
    startFight(world);
    expect(signsShown(world, look), 'locked in').toBe(0);
    win(world);
    expect(run.phase).toBe('cleared');
    const first = signsShown(world, look);
    for (let i = 0; i < 60; i++) press(world);
    expect(signsShown(world, look)).toBe(1);
    expect(first, 'they rise').toBeLessThan(1);
  });

  it('hides them in the refit bay, in the dark between two rooms, once a run ends and in the sandbox', () => {
    const { world, run } = crossroads();
    expect(signsShown(world, look)).toBe(1);
    dropPart(world.floor, 'sprint-legs', world.player, false, world.tuning.salvage);
    openRefit(world);
    expect(world.refit).not.toBeNull();
    expect(signsShown(world, look)).toBe(0);
    world.refit = null;
    standInDoor(world, 'north');
    run.ended = 'lost';
    expect(signsShown(world, look)).toBe(0);
    const other = makeRun(4).world;
    leaveBy(other, doorZones(other)[0]!.side);
    other.run!.phase = 'quiet';
    other.run!.phaseAge = 1000;
    other.run!.transition = { side: 'north', to: 0, age: 1000, swapped: false } as never;
    expect(signsShown(other, look)).toBe(0);
    expect(signsShown({ ...world, run: null }, look)).toBe(0);
  });
});

describe('what a sign at a door says', () => {
  it('names the prize, the kind of room, or what is left in one you have been in', () => {
    const { world } = crossroads({
      north: { prize: 'repair' },
      south: { kind: 'elite' },
      west: { kind: 'bay' },
      east: { state: { visited: true, cleared: true } },
    });
    const { north, south, west, east } = signsOf(world);
    expect(north).toMatchObject({ sign: 'repair', word: 'REPAIR' });
    expect(south).toMatchObject({ sign: 'elite', word: 'ELITE' });
    expect(west).toMatchObject({ sign: 'bay', word: 'SALVAGE BAY' });
    expect(east).toMatchObject({ sign: 'been', word: 'BEEN HERE', line: 'Nothing left' });
    // Where you have been matters less.
    expect(east!.width).toBeLessThan(north!.width);
  });

  it('counts the parts left behind, and points back to the lift', () => {
    const part = { id: 1, partId: 'a', x: 0, y: 0, offline: false };
    const done = { visited: true, cleared: true };
    const line = (kind: RoomKind, floor: RoomState['floor']): string => {
      const { world } = crossroads({ north: { kind, state: { ...done, floor } } });
      return signsOf(world).north!.line;
    };
    expect(line('fight', [part])).toBe('1 part on the floor');
    expect(line('fight', [part, part])).toBe('2 parts on the floor');
    expect(line('boss', [])).toBe('The lift');
    expect(line('boss', [part])).toBe('The lift, and 1 part on the floor');
  });

  it('says only what a salvage bay you have been in still holds', () => {
    const stand = { id: 1, partId: 'a', x: 0, y: 0, offline: false, offer: true as const };
    const line = (floor: RoomState['floor'], benchUsed: boolean): string => {
      const state = { visited: true, floor, benchUsed };
      const { world } = crossroads({ west: { kind: 'bay', state } });
      return signsOf(world).west!.line;
    };
    expect(line([stand], false)).toBe('Parts on offer, and repairs');
    // A part taken from it takes the rest of the offers, so the bench is all that is left.
    expect(line([], false)).toBe('Repairs everything');
    expect(line([stand], true)).toBe('Parts on offer');
  });

  it('does not promise armour where the threat level lets a bench mend parts only', () => {
    const stand = { id: 1, partId: 'a', x: 0, y: 0, offline: false, offer: true as const };
    const line = (visited: boolean, floor: RoomState['floor'], benchUsed = false): string => {
      const { world } = crossroads({
        west: { kind: 'bay', state: { visited, floor, benchUsed } },
      });
      const threat = { ...world.threat, benchMendsPips: false };
      return signsOf({ ...world, threat }).west!.line;
    };
    expect(line(false, [])).toBe('Parts on offer, and repairs to parts');
    expect(line(true, [stand])).toBe('Parts on offer, and repairs to parts');
    expect(line(true, [])).toBe('Repairs parts');
    expect(line(true, [stand], true)).toBe('Parts on offer');
  });

  it('gives no sign to a fight whose prize is not known', () => {
    const { world, run } = crossroads();
    run.map = {
      ...run.map,
      rooms: run.map.rooms.map((room) => ({ ...room, prize: null })),
    };
    expect(doorSigns(world, viewOf(world, world.tuning), world.tuning)).toEqual([]);
  });

  it('shows its words only by the door', () => {
    const { world } = crossroads();
    expect(Object.values(signsOf(world)).map(({ near }) => near)).toEqual([0, 0, 0, 0]);
    standInDoor(world, 'west');
    const { west, north, east } = signsOf(world);
    expect(west!.near).toBe(1);
    expect(north!.near + east!.near).toBe(0);
  });

  it('points at a door outside the view, and stops once you can see it', () => {
    const { world } = crossroads();
    const out = signsOf(world);
    expect(out.north!.toward).toBeCloseTo(-Math.PI / 2, 6);
    expect(out.south!.toward).toBeCloseTo(Math.PI / 2, 6);
    expect(out.east!.toward).toBeCloseTo(0, 6);
    expect(Math.abs(out.west!.toward!)).toBeCloseTo(Math.PI, 6);
    for (const side of SIDES) {
      standInDoor(world, side);
      expect(signsOf(world)[side]!.toward, side).toBeNull();
    }
  });
});

/** The words of a sign as wide and tall as the HUD sets them: measured, no line runs to more than half its size a letter. */
const wordsOf = ({ word, line }: DoorSign, { hud, runHud }: Tuning) => ({
  width:
    Math.max(widthOf(word, runHud.promptSize, 1), line.length * hud.labelSize * 0.5) +
    runHud.outline * 2,
  height: (runHud.promptSize + hud.labelSize) * 1.35,
});

/** What a sign keeps clear of at its fullest: the rows, with notes of the parts just lost, a prompt, a note and a hint of two lines at the foot, the map, and your mech. */
function hudBoxes(world: World, tuning: Tuning, notes = 3, lines = 4): Box[] {
  const { hud, runHud, view } = tuning;
  const { left, right } = footBox(tuning);
  const widest = Math.min(right - left, widthOf('x'.repeat(58), runHud.promptSize));
  const x = footX(tuning, widest);
  const bottom = view.height - hud.margin;
  const top = bottom - runHud.promptSize * 1.35 * lines - runHud.lineGap * 2;
  const picture = mapPicture(world.run!, tuning, hud.margin + hud.labelSize + hud.shadePad);
  return [
    blockBox(tuning, HUD_ROWS, notes),
    { left: x - widest / 2, right: x + widest / 2, top, bottom },
    mapBox(tuning, picture, widthOf('LOWER FOUNDRIES', hud.labelSize, 1)),
    mechBox(world, viewOf(world, tuning), tuning),
  ];
}

const behind: Partial<Record<Side, Behind>> = {
  north: { kind: 'elite' },
  south: { prize: 'repair' },
  west: { prize: 'cache' },
  east: { kind: 'boss', state: { visited: true, cleared: true } },
};
/** The smallest rooms there are, the largest, and two shapes between. */
const SIZES = [
  [1000, 600],
  [1600, 1000],
  [1100, 950],
  [1500, 640],
] as const;

describe.each(HUD_SIZES)('where the signs stand at HUD size %s', (hudSize) => {
  const tuning = defaultTuning();
  applySettings({ hudSize }, tuning);
  const { view } = tuning;

  /** Every place in a room, about 60 pixels apart, with the doors themselves among them. */
  function everywhere(check: (world: World, signs: DoorSign[], where: string) => void): void {
    for (const [width, height] of SIZES) {
      const { world } = crossroads(behind, width, height);
      const places = SIDES.map((side) => {
        standInDoor(world, side);
        return { x: world.player.x, y: world.player.y };
      });
      for (let x = 60; x < width - 40; x += 60) {
        for (let y = 60; y < height - 40; y += 60) places.push({ x, y });
      }
      for (const { x, y } of places) {
        stand(world, x, y);
        const signs = doorSigns(world, viewOf(world, tuning), tuning);
        check(world, signs, `${width} by ${height} at ${Math.round(x)}, ${Math.round(y)}`);
      }
    }
  }

  it('keeps every sign whole in the view, and clear of the rest of the HUD, your mech and the others', () => {
    everywhere((world, signs, where) => {
      const words = signs.map((sign) => wordsOf(sign, tuning));
      const boxes = hudBoxes(world, tuning);
      const placed = placeSigns(signs, words, boxes, tuning);
      expect(placed).toHaveLength(4);
      placed.forEach(({ box }, i) => {
        const what = `${signs[i]!.side}, ${where}`;
        expect(box.left >= 0 && box.top >= 0, what).toBe(true);
        expect(box.right <= view.width && box.bottom <= view.height, what).toBe(true);
        expect(
          boxes.findIndex((other) => meets(box, other)),
          what,
        ).toBe(-1);
        expect(
          placed.findIndex((other, j) => j > i && meets(box, other.box)),
          what,
        ).toBe(-1);
      });
    });
  });

  it('leaves the way out clear', () => {
    for (const [width, height] of SIZES) {
      const { world } = crossroads(behind, width, height);
      for (const side of SIDES) {
        standInDoor(world, side);
        const seen = viewOf(world, tuning);
        const signs = doorSigns(world, seen, tuning);
        const words = signs.map((sign) => wordsOf(sign, tuning));
        const placed = placeSigns(signs, words, hudBoxes(world, tuning), tuning);
        const { rect } = doorZones(world).find((door) => door.side === side)!;
        const from = viewPoint(seen, rect);
        const door = { left: from.x, top: from.y, right: from.x + rect.w, bottom: from.y + rect.h };
        placed.forEach(({ box }, i) =>
          expect(meets(box, door), `${signs[i]!.side} over ${side}, ${width} by ${height}`).toBe(
            false,
          ),
        );
      }
    }
  });

  it('stands each by its own wall, near its door', () => {
    everywhere((world, signs, where) => {
      const words = signs.map((sign) => wordsOf(sign, tuning));
      const placed = placeSigns(signs, words, hudBoxes(world, tuning, 0, 2), tuning);
      signs.forEach(({ side }, i) => {
        const { x, y } = placed[i]!;
        const out = { north: -y, south: y, west: -x, east: x }[side];
        const middle = { north: -270, south: 270, west: -480, east: 480 }[side];
        expect(out, `${side}, ${where}`).toBeGreaterThan(middle);
      });
    });
  });
});

describe('the nearest clear spot', () => {
  const inside = { left: 0, top: 0, right: 100, bottom: 100 };
  const box = (left: number, top: number, width: number, height: number): Box => ({
    ...{ left, top, right: left + width, bottom: top + height },
  });

  it('is where the box already is, if nothing is in the way', () => {
    expect(clearSpot(box(10, 10, 20, 20), [box(50, 50, 10, 10)], inside, 2)).toEqual(
      box(10, 10, 20, 20),
    );
  });

  it('is the shortest way out of whatever it lies on, with a gap, and inside the edges', () => {
    expect(clearSpot(box(40, 40, 20, 20), [box(35, 55, 40, 40)], inside, 2)).toEqual(
      box(40, 33, 20, 20),
    );
    expect(clearSpot(box(90, 40, 20, 20), [], inside, 2)).toEqual(box(80, 40, 20, 20));
    // Stepping off the first would put it on the second.
    const both = clearSpot(
      box(40, 40, 20, 20),
      [box(35, 55, 40, 40), box(30, 10, 40, 20)],
      inside,
      2,
    );
    expect(meets(both, box(35, 55, 40, 40)) || meets(both, box(30, 10, 40, 20))).toBe(false);
  });

  it('is only held inside where there is no room at all', () => {
    expect(clearSpot(box(90, 90, 20, 20), [inside], inside, 0)).toEqual(box(80, 80, 20, 20));
  });
});
