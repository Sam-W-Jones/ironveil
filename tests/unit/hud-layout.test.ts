import { describe, expect, it } from 'vitest';
import { defaultTuning, type Tuning } from '../../src/config/tuning';
import { loadBuiltInContent } from '../../src/data/content';
import {
  BANNER_GAP,
  bannerFoot,
  barX,
  blockBox,
  bossBarY,
  footBox,
  footX,
  HUD_ROWS,
  labelPx,
  mapBox,
  markX,
  noteStep,
  placeLabel,
  plateHeight,
  platePad,
  rowStep,
  rowY,
  spreadLabels,
  stackUp,
  standLabels,
  topSpan,
  type Box,
} from '../../src/game/hudLayout';
import { HINTS } from '../../src/game/hints';
import { mapPicture } from '../../src/game/runMap';
import { DEFAULT_BINDINGS } from '../../src/input/bindings';
import { inputNames } from '../../src/input/names';
import type { MapRoom } from '../../src/sim/map';
import type { Run } from '../../src/sim/runState';
import { applySettings } from '../../src/save/applySettings';
import { HUD_SIZES, TEXT_SIZES } from '../../src/save/settings';
import { wordPx } from '../../src/ui/wordsRule';
import { makeRun } from './runWorlds';
import { widthOf } from './textWidth';

const content = loadBuiltInContent();
const names = inputNames('keys', DEFAULT_BINDINGS);

const tuned = (
  hudSize: (typeof HUD_SIZES)[number],
  text: (typeof TEXT_SIZES)[number] = 'normal',
): Tuning => {
  const tuning = defaultTuning();
  applySettings({ hudSize, text }, tuning);
  return tuning;
};

/** The longest sector map there can be: 7 rooms across and 8 down, all of them known. */
function longMap(): Run {
  const rooms: MapRoom[] = [];
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 7; x++) {
      rooms.push({ id: rooms.length, kind: 'fight', x, y, doors: {} } as unknown as MapRoom);
    }
  }
  return {
    map: { sectorId: '', rooms, cols: 7, rows: 8 },
    rooms: rooms.map(() => ({ visited: true })),
    roomId: 0,
  } as unknown as Run;
}

const meets = (a: Box, b: Box): boolean =>
  a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

const sectorNames = content.sectors.map(({ name }) => name.toUpperCase());
const bossNames = [...content.enemies.values()]
  .filter(({ rank }) => rank === 'boss')
  .map(({ name }) => name.toUpperCase());

const SIZES = HUD_SIZES.flatMap((size) => TEXT_SIZES.map((text) => [size, text] as const));

describe.each(SIZES)('the HUD at size %s and text %s in the 960 by 540 view', (size, text) => {
  const tuning = tuned(size, text);
  const { hud, runHud: look, view, words } = tuning;
  /** The sizes as drawn: the labels of the rows and the map, and the words that come and go. */
  const label = labelPx(tuning);
  const prompt = wordPx(look.promptSize, words);
  const note = wordPx(hud.labelSize, words);
  const lineHeight = prompt * 1.35;

  /** The words the foot can hold at once, the most it ever says, as a box: each on its plate, and the highest gives way where they would climb into the middle. */
  const foot = (): { box: Box } => {
    const room = footBox(tuning);
    const wrap = room.right - room.left;
    const texts = [
      ['E   RIDE THE LIFT', '3 parts on the floor will be left behind', 'SYSTEMS: Kestrel Uplink'],
      HINTS.map((hint) => hint.text(names, makeRun(1).world)),
    ];
    const wide = (t: string): number => widthOf(t, prompt) + 2 * Math.round(prompt * 0.35);
    const widest = Math.min(wrap, Math.max(...texts.flat().map(wide)));
    const tall = (t: string): number =>
      Math.ceil(wide(t) / wrap) * lineHeight + 2 * platePad(prompt);
    const heights = [tall(''), tall(texts[0]![1]!), Math.max(...texts[1]!.map(tall))].map((h) =>
      Math.max(h, lineHeight),
    );
    const bottom = view.height - hud.margin;
    const topOf = (n: number): number =>
      bottom - heights.slice(0, n).reduce((a, b) => a + b, 0) - look.lineGap * (n - 1);
    let n = heights.length;
    while (n > 1 && topOf(n) < view.height * words.footBand) n -= 1;
    const x = footX(tuning, widest);
    return { box: { left: x - widest / 2, right: x + widest / 2, top: topOf(n), bottom } };
  };

  const picture = mapPicture(longMap(), tuning, hud.margin + label + hud.shadePad);
  const nameWidth = Math.max(...sectorNames.map((name) => widthOf(name, label, 1)));
  const map = mapBox(tuning, picture, nameWidth);
  const block = blockBox(tuning, HUD_ROWS);
  /** Your scrap, on its plate under the map: as runHud.ts stands it. */
  const scrapWidth = widthOf('SCRAP 128', note) + 2 * Math.round(note * 0.35);
  const scrap: Box = {
    left: view.width - hud.margin - scrapWidth,
    right: view.width - hud.margin,
    top: map.bottom + look.lineGap / 2,
    bottom: map.bottom + look.lineGap / 2 + note * 1.35 + 2 * platePad(note),
  };

  it('keeps the rows, the lines at the foot, the map and the boss bar apart', () => {
    const { box } = foot();
    expect(block.left).toBeGreaterThanOrEqual(0);
    expect(block.bottom).toBeLessThanOrEqual(view.height + hud.shadePad);
    expect(meets(block, box), 'rows and foot').toBe(false);
    expect(meets(block, map), 'rows and map').toBe(false);
    expect(meets(box, map), 'foot and map').toBe(false);
    expect(box.right).toBeLessThanOrEqual(view.width - hud.margin);
    expect(map.left).toBeGreaterThan(view.width / 3);
    expect(meets(scrap, map) || meets(scrap, box) || meets(scrap, block), 'your scrap').toBe(false);
    expect(scrap.left).toBeGreaterThan(map.left);

    const bar = topSpan(tuning, map.left, look.bossWidth);
    const barBox = {
      left: bar.x,
      right: bar.x + bar.width,
      top: hud.margin,
      bottom: bossBarY(tuning) + look.bossHeight,
    };
    expect(bar.x).toBeGreaterThanOrEqual(hud.margin);
    expect(bar.width, 'a bar worth its name').toBeGreaterThanOrEqual(look.bossWidth * 0.55);
    expect(meets(barBox, map), 'boss bar and map').toBe(false);
    expect(meets(barBox, block) || meets(barBox, box)).toBe(false);
  });

  it('keeps each label inside its row, with the longest words', () => {
    const labels = [...HUD_ROWS, 'STILLNESS', 'EXCHANGE'];
    for (const word of labels) {
      expect(widthOf(word, label), word).toBeLessThanOrEqual(barX(tuning) - hud.margin);
    }
    // The marks end before the bars do.
    expect(markX(tuning, 5) + hud.slotSize).toBeLessThanOrEqual(markX(tuning, 0) + hud.barWidth);
    const first = rowY(tuning, HUD_ROWS, 'PARTS');
    expect(first - rowStep(tuning) / 2).toBeGreaterThanOrEqual(block.top + hud.shadePad - 0.001);
  });

  it('fits a boss card or a sector banner left of the map, and clear of the boss bar', () => {
    const banner = wordPx(look.bannerSize, words);
    const wideBanner = Math.max(
      ...[...sectorNames, ...bossNames].map((name) => widthOf(name, banner, 5)),
    );
    const span = topSpan(tuning, map.left, wideBanner);
    // With both settings at their largest the longest is drawn a little smaller, to fit.
    expect(span.width / wideBanner).toBeGreaterThan(size === 1.5 && text === 'large' ? 0.9 : 0.999);
    expect(span.x + span.width).toBeLessThanOrEqual(map.left);
    const [small, large] = [plateHeight(prompt), plateHeight(banner)];
    const bottom = bannerFoot(tuning, small, large);
    expect(bottom - large - BANNER_GAP - small).toBeGreaterThan(bossBarY(tuning) + look.bossHeight);
    expect(bottom).toBeLessThan(view.height * (size === 1.5 && text === 'large' ? 0.45 : 0.37));
    // A boss's name over its bar fits as well.
    const longest = Math.max(...bossNames.map((name) => widthOf(name, prompt)));
    expect(topSpan(tuning, map.left, longest).width).toBeCloseTo(longest, 6);
  });

  it('stands the notes of offline parts over the marks, on the backing, clear of everything', () => {
    const { box } = foot();
    const x = markX(tuning, 0);
    const y = rowY(tuning, HUD_ROWS, 'PARTS') - rowStep(tuning) / 2 - look.lineGap / 2;
    const step = noteStep(tuning);
    const widest = widthOf('RIGHT ARM OFFLINE', note, 1);
    // Three at once: the newest nearest the marks, the rest above it.
    const high = plateHeight(note);
    expect(step).toBeGreaterThanOrEqual(high);
    const notes = { left: x, right: x + widest, top: y - 2 * step - high, bottom: y };
    const backing = blockBox(tuning, HUD_ROWS, 3);
    expect(notes.left).toBeGreaterThanOrEqual(backing.left);
    expect(notes.top).toBeGreaterThanOrEqual(backing.top);
    expect(meets(backing, box)).toBe(false);
    // Each has a plate of its own, and may reach past the backing: the lines at the foot give way to it.
    expect(footBox(tuning, notes.right).left).toBeGreaterThan(notes.right);
    expect(notes.right).toBeLessThan(view.width * 0.6);
    expect(meets(notes, map) || meets(notes, scrap)).toBe(false);
    expect(meets(backing, map) || meets(backing, scrap)).toBe(false);
  });
});

describe('the sizes', () => {
  it('start from labels that can be read at a glance, and grow from there', () => {
    const usual = defaultTuning();
    expect(usual.hud.labelSize).toBe(13);
    expect(usual.hud.barHeight).toBe(3);
    expect(tuned(1.5).hud.labelSize).toBeCloseTo(19.5, 9);
    expect(tuned(1.25).runHud.promptSize).toBeCloseTo(usual.runHud.promptSize * 1.25, 9);
  });

  it('grow with the Text setting too, labels, rows and column, but not twice over with the HUD size', () => {
    for (const size of HUD_SIZES) {
      const [usual, large] = [tuned(size), tuned(size)];
      applySettings({ text: 'large' }, large);
      const px = labelPx(large);
      expect(px).toBeCloseTo(Math.max(usual.hud.labelSize, 13 * large.words.scale), 9);
      for (const label of [...HUD_ROWS, 'STILLNESS'])
        expect(widthOf(label, px), label).toBeLessThanOrEqual(barX(large) - large.hud.margin);
      const step = rowY(large, HUD_ROWS, 'HEAT') - rowY(large, HUD_ROWS, 'ARMOUR');
      expect(step).toBeGreaterThan(px * 1.35);
      // And there is still room beside the rows for the lines at the foot.
      const { left, right } = footBox(large);
      expect(right - left).toBeGreaterThan(large.view.width * 0.4);
    }
  });
});

describe('the foot', () => {
  const tuning = defaultTuning();

  it('stands as near the middle of the view as the rows and the edge allow', () => {
    const { left, right } = footBox(tuning);
    expect(footX(tuning, 100)).toBe(tuning.view.width / 2);
    expect(footX(tuning, right - left)).toBeCloseTo((left + right) / 2, 9);
    expect(footX(tuning, 10_000)).toBeCloseTo((left + right) / 2, 9);
    const wide = (right - left) * 0.9;
    const x = footX(tuning, wide);
    expect(x - wide / 2).toBeGreaterThanOrEqual(left - 1e-9);
    expect(x + wide / 2).toBeLessThanOrEqual(right + 1e-9);
  });

  it('stacks its lines up from the bottom with a gap between', () => {
    expect(stackUp(500, [20, 30, 10], 5)).toEqual([500, 475, 440]);
    expect(stackUp(500, [], 5)).toEqual([]);
  });
});

describe('the top', () => {
  const tuning = defaultTuning();

  it('keeps to the room left of the map, as near the middle as it fits', () => {
    expect(topSpan(tuning, Infinity, 300)).toEqual({ x: 330, width: 300 });
    const near = topSpan(tuning, 600, 300);
    expect(near.x + near.width).toBeLessThanOrEqual(600 - tuning.hud.shadePad);
    const tight = topSpan(tuning, 300, 800);
    expect(tight.x).toBe(tuning.hud.margin);
    expect(tight.x + tight.width).toBeLessThanOrEqual(300);
  });
});

describe('labels that clash', () => {
  it('step down, from the highest, until they are apart', () => {
    const tags = [
      { x: 100, y: 50, width: 60 },
      { x: 110, y: 52, width: 60 },
      { x: 120, y: 50, width: 60 },
      { x: 400, y: 50, width: 60 },
    ];
    const ys = spreadLabels(tags, 12);
    expect(ys[3]).toBe(50);
    const near = [ys[0]!, ys[1]!, ys[2]!].sort((a, b) => a - b);
    expect(near[1]! - near[0]!).toBeGreaterThanOrEqual(12);
    expect(near[2]! - near[1]!).toBeGreaterThanOrEqual(12);
    expect(near[0]).toBeGreaterThanOrEqual(50);
  });

  it('are left where they are when they stand clear', () => {
    const tags = [
      { x: 100, y: 50, width: 60 },
      { x: 300, y: 50, width: 60 },
      { x: 100, y: 200, width: 60 },
    ];
    expect(spreadLabels(tags, 12)).toEqual([50, 50, 200]);
  });

  it('are the names of two traits too, twice as long, and at the edge of the view', () => {
    const { hud, view } = defaultTuning();
    const names = ['OVERCHARGED, SWIFT', 'OVERCHARGED, VOLATILE', 'PLATED, VOLATILE', 'SWIFT'];
    const tags = names.flatMap((text, i) =>
      [40, 470, 930].map((from) => ({
        ...{ x: from + (i - 1.5) * 90, y: 200 + (i % 2) * 5 },
        width: widthOf(text, hud.labelSize, 1),
      })),
    );
    const height = hud.labelSize + 2;
    const places = standLabels(tags, height, view.width, hud.shadePad);
    places.forEach((a, i) => {
      expect(a.x - tags[i]!.width / 2).toBeGreaterThanOrEqual(0);
      expect(a.x + tags[i]!.width / 2).toBeLessThanOrEqual(view.width);
      places.slice(0, i).forEach((b, j) => {
        const beside = Math.abs(a.x - b.x) >= (tags[i]!.width + tags[j]!.width) / 2 - 1e-6;
        expect(beside || Math.abs(a.y - b.y) >= height - 1e-6).toBe(true);
      });
    });
  });
});

describe('a label by a thing', () => {
  const at = { x: 300, y: 300 };
  const box = (left: number, top: number, right: number, bottom: number): Box => ({
    left,
    top,
    right,
    bottom,
  });

  it('goes below it, or above when something is in the way, or over it all', () => {
    expect(placeLabel(at, 100, 30, 20, [])).toBe(320);
    expect(placeLabel(at, 100, 30, 20, [box(0, 330, 960, 540)])).toBe(250);
    expect(placeLabel(at, 100, 30, 20, [box(0, 330, 960, 540), box(0, 200, 960, 290)])).toBe(
      200 - 20 - 30,
    );
    // Nor does a map at the top of the view send it off the top of it.
    const map = box(430, 0, 960, 120);
    const taken = [map, box(0, 330, 960, 540), box(0, 140, 960, 240)];
    expect(placeLabel(at, 100, 30, 20, taken, 540)).toBe(250);
    // Where the only room left is on the thing itself, there is none.
    expect(placeLabel({ x: 480, y: 285 }, 100, 30, 20, taken, 540)).toBeNull();
    // Off to one side, nothing is in the way.
    expect(placeLabel(at, 100, 30, 20, [box(500, 0, 960, 540)])).toBe(320);
  });
});
