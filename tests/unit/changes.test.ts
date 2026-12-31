import { describe, expect, it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import { loadBuiltInContent, type Content } from '../../src/data/content';
import { isSound } from '../../src/data/couplings';
import {
  contentChanges,
  describeChanges,
  resetContent,
  resetTuning,
  tuningChanges,
} from '../../src/ui/changes';

describe('tuning changes', () => {
  it('are empty when nothing has moved', () => {
    expect(tuningChanges(defaultTuning(), defaultTuning())).toEqual({});
  });

  it('list only the values that moved, by group', () => {
    const current = defaultTuning();
    current.floor.plateSize = 96;
    current.floor.litColor = '#3a2a50';
    current.loop.snapMs = 2;
    expect(tuningChanges(current, defaultTuning())).toEqual({
      floor: { plateSize: 96, litColor: '#3a2a50' },
      loop: { snapMs: 2 },
    });
  });

  it('reset in place, so code holding the object sees the defaults', () => {
    const current = defaultTuning();
    const { floor } = current;
    floor.plateSize = 96;
    current.debug.refreshMs = 900;
    resetTuning(current, defaultTuning());
    expect(current.floor).toBe(floor);
    expect(current).toEqual(defaultTuning());
  });
});

describe('content changes', () => {
  it('are empty when nothing has moved', () => {
    expect(contentChanges(loadBuiltInContent(), loadBuiltInContent())).toEqual({});
  });

  it('give each changed file whole, ready to paste back', () => {
    const current = loadBuiltInContent();
    current.room.cover[2]!.x = 560;
    current.patterns.get('husk-ring')!.speed = 150;
    const changes = contentChanges(current, loadBuiltInContent()) as Record<string, unknown>;

    expect(Object.keys(changes).sort()).toEqual(['patterns.json', 'room.json']);
    expect(changes['room.json']).toEqual(current.room);
    // What modifiers made is not in the files, so it is not in the changes.
    expect(changes['patterns.json']).toEqual(
      [...current.patterns.values()].filter(({ id }) => !id.includes('+')),
    );
  });

  it('reset in place, without sharing objects with the originals', () => {
    const current = loadBuiltInContent();
    const original = loadBuiltInContent();
    const ring = current.patterns.get('husk-ring')!;
    const husk = current.enemies.get('husk')!;
    const legs = current.parts.get('biped-legs')!;
    ring.speed = 150;
    husk.health = 99;
    current.room.cover[0]!.w = 200;
    if (legs.slot === 'legs') legs.dash.cooldownMs = 300;

    resetContent(current, original);
    expect(current.patterns.get('husk-ring')).toBe(ring);
    expect(current.enemies.get('husk')).toBe(husk);
    expect(current.parts.get('biped-legs')).toBe(legs);
    expect(contentChanges(current, original)).toEqual({});

    current.room.cover[0]!.w = 10;
    expect(original.room.cover[0]!.w).toBe(96);
  });
});

describe('threat changes', () => {
  it('give threats.json whole, and are put back in place', () => {
    const current = loadBuiltInContent();
    const original = loadBuiltInContent();
    const level = current.threats[4]!;
    if (level.adds.healthScale !== undefined) level.adds.healthScale = 1.5;
    expect(contentChanges(current, original)).toEqual({ 'threats.json': current.threats });
    resetContent(current, original);
    expect(current.threats[4]).toBe(level);
    expect(contentChanges(current, original)).toEqual({});
  });
});

describe('coupling changes', () => {
  const reachOf = (content: Content): { reach: number } =>
    (content.couplings.get('longedge')!.parts[1].set as { edge: { reach: number } }).edge;

  it('give couplings.json whole, and are put back in place', () => {
    const [current, original] = [loadBuiltInContent(), loadBuiltInContent()];
    reachOf(current).reach = 2;
    expect(contentChanges(current, original)).toEqual({
      'couplings.json': [...current.couplings.values()],
    });
    resetContent(current, original);
    expect(contentChanges(current, original)).toEqual({});
  });

  it('are refused when they would make no part', () => {
    const content = loadBuiltInContent();
    const edge = content.couplings.get('longedge')!;
    expect(isSound(edge, content.parts)).toBe(true);
    reachOf(content).reach = -1;
    expect(isSound(edge, content.parts)).toBe(false);
  });
});

describe('describeChanges', () => {
  it('gives a changed part as the whole parts file', () => {
    const current = loadBuiltInContent();
    const core = current.parts.get('fission-core')!;
    if (core.slot === 'core') core.coolRate = 45;
    const changes = contentChanges(current, loadBuiltInContent());
    expect(changes).toEqual({
      'parts.json': [...current.parts.values()].filter((part) => !part.base),
    });
  });

  it('writes tuning and content changes as one JSON object', () => {
    const tuning = defaultTuning();
    tuning.floor.plateSize = 96;
    const content = loadBuiltInContent();
    content.room.cover[2]!.x = 560;
    const text = describeChanges(tuning, defaultTuning(), content, loadBuiltInContent());
    const parsed = JSON.parse(text) as { tuning: unknown; content: Record<string, unknown> };

    expect(parsed.tuning).toEqual({ floor: { plateSize: 96 } });
    expect(Object.keys(parsed.content)).toEqual(['room.json']);
    expect(Object.keys(parsed)).toEqual(['tuning', 'content']);
  });

  it('puts the build first, when it is given', () => {
    const build = { ...loadBuiltInContent().builds.get('start')!.slots, rightArm: 'scattergun' };
    const text = describeChanges(
      defaultTuning(),
      defaultTuning(),
      loadBuiltInContent(),
      loadBuiltInContent(),
      build,
    );
    const parsed = JSON.parse(text) as Record<string, unknown>;
    expect(Object.keys(parsed)).toEqual(['build', 'tuning', 'content']);
    expect(parsed.build).toEqual(build);
  });
});
