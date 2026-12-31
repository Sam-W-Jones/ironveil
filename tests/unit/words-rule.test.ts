import { describe, expect, it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import { HINTS } from '../../src/game/hints';
import { SIGN_WORDS } from '../../src/game/signs';
import { DEFAULT_BINDINGS } from '../../src/input/bindings';
import { inputNames } from '../../src/input/names';
import { loadBuiltInLaunches } from '../../src/launch/loadLaunches';
import { schedule } from '../../src/launch/schedule';
import { secondsOf } from '../../src/stage/scenes/sceneRun';
import {
  onScreen,
  plateContrast,
  SCREEN_INK,
  SCREEN_INK_UNDER,
  VIEW_HEIGHT,
  wordMs,
  wordPx,
} from '../../src/ui/wordsRule';
import { SLOT_NAMES } from '../../src/sim/build';
import { scenesOf } from '../../src/data/sceneContent';
import { applySettings } from '../../src/save/applySettings';
import { book, content } from './sceneStage';
import { makeRun } from './runWorlds';

/**
 * The one rule for the words that come and go: every kind of text in the
 * game, from its data, is up long enough, drawn large enough and dark enough
 * on its plate, on a screen 1280 by 720 and on one 960 by 540.
 */

const tuning = defaultTuning();
const { words } = tuning;
const SCREENS = [
  { width: 1280, height: 720 },
  { width: 960, height: 540 },
] as const;

describe('the rule', () => {
  it('is a base and a time for each letter, never under the floor', () => {
    expect(wordMs('', words)).toBe(words.floorMs);
    expect(wordMs('x'.repeat(10), words)).toBe(words.floorMs);
    expect(wordMs('x'.repeat(60), words)).toBe(words.baseMs + 60 * words.letterMs);
    expect(words.floorMs).toBeGreaterThanOrEqual(2400);
  });

  it('keeps a size from falling under the least, and makes Large a third larger', () => {
    expect(wordPx(8, words)).toBe(words.minPx);
    expect(wordPx(30, words)).toBe(30);
    const large = defaultTuning();
    applySettings({ text: 'large' }, large);
    expect(large.words.scale).toBeCloseTo(4 / 3, 1);
    expect(wordPx(30, large.words)).toBeCloseTo(30 * large.words.largeScale, 9);
    applySettings({ text: 'normal' }, large);
    expect(large.words.scale).toBe(1);
  });
});

describe('the contrast of the ink on the plate, over the brightest picture', () => {
  it.each([
    ['the words of the launch and the cutscenes', SCREEN_INK],
    ['the words in a fight', tuning.runHud.hereColor],
    ['a speaker, a sector and a note', words.nameColor],
    ['the line under a caption', SCREEN_INK_UNDER],
  ])('is at least 7 to 1 for %s', (_what, ink) => {
    expect(plateContrast(ink, words)).toBeGreaterThanOrEqual(7);
  });
});

describe('the launch words', () => {
  const sets = loadBuiltInLaunches();
  /** The longest a place or an enemy is called. */
  const facts = { place: 'Middle Halls', enemy: 'the Gatekeeper' };
  const filled = (text: string): string =>
    text.replace('{place}', facts.place).replace('{enemy}', facts.enemy);

  it('are each up for the rule, with a pause in which nothing is said between', () => {
    for (const set of sets) {
      const lines = set.lines.map((line) => ({ ...line, text: filled(line.text) }));
      const { slots } = schedule(lines, tuning.launch, words);
      slots.forEach((slot, i) => {
        expect(slot.to - slot.from, set.id).toBeGreaterThanOrEqual(2400);
        expect(slot.to - slot.from, set.id).toBe(wordMs(slot.line.text, words));
        if (i > 0) expect(slot.from - slots[i - 1]!.to, set.id).toBeGreaterThanOrEqual(400);
      });
    }
  });

  /** The text's size in pixels, as launch.css works it out: 39 of the 1672 by 941 layout, never under the least. */
  const launchPx = (width: number, height: number, scale: number): number => {
    const u = Math.min(width / 1672, height / 941);
    return Math.max(words.launchMinPx * scale, u * 39 * scale);
  };

  it.each(SCREENS)('are large enough at $width by $height', ({ width, height }) => {
    expect(launchPx(width, height, 1)).toBeGreaterThanOrEqual(20);
    if (height === 720) expect(launchPx(width, height, 1)).toBeGreaterThanOrEqual(29);
    expect(launchPx(width, height, words.largeScale)).toBeGreaterThan(
      launchPx(width, height, 1) * 1.3,
    );
  });
});

describe('the captions of the cutscenes', () => {
  const captions = scenesOf(book, 'entrance').flatMap((scene) =>
    scene.cues.flatMap((cue) =>
      cue.kind === 'caption' ? [{ scene, cue, id: `${scene.id}: ${cue.text}` }] : [],
    ),
  );

  it('are there for every boss', () => {
    expect(captions.length).toBeGreaterThanOrEqual(6);
  });

  it('are up for as long as the rule asks, the first time and when the entrance is seen again', () => {
    for (const { scene, cue, id } of captions) {
      const need = wordMs(cue.under ?? cue.text, words);
      // The slowest a showing may be paced: the scenes vary theirs a little.
      const pace = 1 - scene.vary.pace;
      const full = secondsOf(scene, tuning, pace, false);
      expect((cue.until - cue.at) * full * 1000, id).toBeGreaterThanOrEqual(need);
      // Shown again, it starts at its `brief` share, with the caption up from the first frame.
      const brief = secondsOf(scene, tuning, 1, true);
      const from = Math.max(cue.at, scene.brief);
      expect((cue.until - from) * brief * 1000, `${id} (again)`).toBeGreaterThanOrEqual(need);
      expect(cue.until, id).toBeLessThanOrEqual(0.95);
    }
  });

  it.each(SCREENS)('are large enough at $width by $height', ({ height }) => {
    // The name is 6.4 per cent of the picture's height and the line under it 3.6, at the least.
    expect(Math.max(words.minPx, 0.036 * height)).toBeGreaterThanOrEqual(words.minPx);
    expect(0.036 * height).toBeGreaterThanOrEqual(height === 540 ? 19 : 25);
    expect(0.064 * height).toBeGreaterThanOrEqual(34);
  });
});

describe("the words of a run's end", () => {
  // menu.css: the summary's text is 24 of the 1672 by 941 layout, never under 16 px, times the Text scale.
  it.each(SCREENS)(
    'are no smaller than the least at $width by $height, at either size',
    ({ width, height }) => {
      const u = Math.min(width / 1672, height / 941);
      for (const scale of [1, words.largeScale]) {
        expect(Math.max(16, u * 24) * scale).toBeGreaterThanOrEqual(words.minPx * scale);
      }
    },
  );
});

describe('the words in the HUD', () => {
  const { runHud, hud } = tuning;

  it.each(SCREENS)(
    'are no smaller than the least at $width by $height, at either size',
    ({ height }) => {
      for (const scale of [1, words.largeScale]) {
        const look = { ...words, scale };
        for (const [what, base] of [
          ['prompt, notes and hints', runHud.promptSize],
          ['trait and offline notes', hud.labelSize],
          ['the sector and the boss', runHud.bannerSize],
        ] as const) {
          const px = onScreen(wordPx(base, look), height);
          expect(px, `${what} at ${scale}`).toBeGreaterThanOrEqual(
            (words.minPx * height * scale) / VIEW_HEIGHT - 1e-9,
          );
          expect(px, what).toBeGreaterThanOrEqual(16);
        }
      }
    },
  );

  it('keeps every hint up for as long as it takes to read', () => {
    const { world } = makeRun(1);
    const names = inputNames('keys', DEFAULT_BINDINGS);
    for (const hint of HINTS) {
      const text = hint.text(names, world);
      const asked = wordMs(text, words);
      expect(asked, text).toBeGreaterThanOrEqual(2400);
      // A line that only tells you something is told for its whole time, and not said again.
      if (!hint.count) expect(tuning.hints.tellMs, text).toBeGreaterThanOrEqual(asked);
    }
  });

  it('names the sectors, bosses, traits, slots and prizes, each long enough', () => {
    const texts = [
      ...content.sectors.map(({ name }) => name.toUpperCase()),
      ...[...content.enemies.values()].map(({ name }) => name.toUpperCase()),
      ...[...content.elites.values()].map(({ name }) => name.toUpperCase()),
      ...SLOT_NAMES.map((slot) => `${slot.toUpperCase()} OFFLINE`),
      ...Object.values(SIGN_WORDS).map(({ word }) => word.toUpperCase()),
    ];
    for (const text of texts) expect(wordMs(text, words), text).toBeGreaterThanOrEqual(2400);
    expect(tuning.runHud.paidMs).toBeGreaterThanOrEqual(words.floorMs);
  });

  it('keeps to the top and the foot of the view, so that the middle is clear in a fight', () => {
    expect(words.topBand).toBeLessThanOrEqual(0.35);
    expect(words.footBand).toBeGreaterThanOrEqual(0.7);
    expect(words.stackMost).toBeLessThanOrEqual(3);
  });
});
