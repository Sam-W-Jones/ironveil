import { describe, expect, it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import { loadBuiltInContent } from '../../src/data/content';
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
    current.room.gridSpacing = 32;
    current.room.coverColor = '#3a2a50';
    current.loop.snapMs = 2;
    expect(tuningChanges(current, defaultTuning())).toEqual({
      room: { gridSpacing: 32, coverColor: '#3a2a50' },
      loop: { snapMs: 2 },
    });
  });

  it('reset in place, so code holding the object sees the defaults', () => {
    const current = defaultTuning();
    const room = current.room;
    current.room.gridSpacing = 32;
    current.debug.refreshMs = 900;
    resetTuning(current, defaultTuning());
    expect(current.room).toBe(room);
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
    expect(changes['patterns.json']).toEqual([...current.patterns.values()]);
  });

  it('reset in place, without sharing objects with the originals', () => {
    const current = loadBuiltInContent();
    const original = loadBuiltInContent();
    const ring = current.patterns.get('husk-ring')!;
    const husk = current.enemies.get('husk')!;
    ring.speed = 150;
    husk.health = 99;
    current.room.cover[0]!.w = 200;

    resetContent(current, original);
    expect(current.patterns.get('husk-ring')).toBe(ring);
    expect(current.enemies.get('husk')).toBe(husk);
    expect(contentChanges(current, original)).toEqual({});

    current.room.cover[0]!.w = 10;
    expect(original.room.cover[0]!.w).toBe(96);
  });
});

describe('describeChanges', () => {
  it('writes tuning and content changes as one JSON object', () => {
    const tuning = defaultTuning();
    tuning.room.gridSpacing = 32;
    const content = loadBuiltInContent();
    content.room.cover[2]!.x = 560;
    const text = describeChanges(tuning, defaultTuning(), content, loadBuiltInContent());
    const parsed = JSON.parse(text) as { tuning: unknown; content: Record<string, unknown> };

    expect(parsed.tuning).toEqual({ room: { gridSpacing: 32 } });
    expect(Object.keys(parsed.content)).toEqual(['room.json']);
  });
});
