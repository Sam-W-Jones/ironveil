import { describe, expect, it } from 'vitest';
import {
  firstLanding,
  isHome,
  loadBuiltInScenes,
  parseScenes,
  sceneFor,
  scenesOf,
} from '../../src/data/sceneContent';
import { loadBuiltInContent } from '../../src/data/content';
import file from '../../src/data/scenes.json';

const book = loadBuiltInScenes();
const landings = scenesOf(book, 'landing');

/** The file with one landing changed, to see what the check says of it. */
const changed = (change: (scene: Record<string, unknown>) => void): unknown => {
  const copy = structuredClone(file) as { scenes: Record<string, unknown>[] };
  change(copy.scenes[0]!);
  return copy;
};

describe('the scenes file', () => {
  it('has the one landing every run begins with, and the eight that are drawn after it', () => {
    expect(firstLanding(book)?.id).toBe('first-landing');
    expect(landings.filter(({ first }) => first)).toHaveLength(1);
    const drawn = landings.filter(({ first }) => !first);
    expect(drawn.map(({ id }) => id).sort()).toEqual(
      ['anchor', 'break-in', 'burn', 'hard-drop', 'kick-off', 'pod', 'roll', 'skid'].sort(),
    );
  });

  it('ends every landing as the simulation has the mech: on the mark, upright, and in no pose', () => {
    for (const { id, cast } of landings) {
      const { path, pose } = cast.mech!;
      const { turn, pitch, roll, ...last } = path.at(-1)!;
      expect(last, id).toMatchObject({ ahead: 0, side: 0, up: 0, along: 0, hidden: false });
      // One that has gone right round is upright again.
      for (const degrees of [turn, pitch, roll]) expect(Math.abs(degrees % 360), id).toBe(0);
      expect(book.poses.get(pose.at(-1)!.pose), id).toEqual({});
      // Before the camera goes home, so that nobody sees it settle from above.
      expect(path.at(-1)!.at, id).toBeLessThan(1);
    }
  });

  it('shows, stamps and sounds a landing for legs of every kind', () => {
    for (const { id, cues, shots } of landings) {
      for (const legs of ['cushioned', 'touching'] as const) {
        const own = cues.filter((cue) => !cue.legs || cue.legs === legs);
        const kinds = new Set(own.map(({ kind }) => kind));
        for (const kind of ['dust', 'shake', 'sound'] as const) {
          expect(kinds, `${id}, ${legs}`).toContain(kind);
        }
        // Only what strikes the floor breaks it.
        const marks = own.filter((cue) => cue.kind === 'mark' && cue.on.endsWith('Foot'));
        if (legs === 'cushioned') expect(marks, id).toEqual([]);
      }
      expect(shots.filter((shot) => !isHome(shot)).length, id).toBeGreaterThanOrEqual(1);
    }
  });

  it('gives an entrance or an end to a boss there is, and no more than one of each', () => {
    const { enemies } = loadBuiltInContent();
    const taken = [...book.scenes.values()].flatMap(({ id, kind, boss }) => {
      if (kind === 'landing') return [];
      expect(enemies.get(boss ?? '')?.rank, id).toBe('boss');
      expect(sceneFor(book, kind, boss!)?.id).toBe(id);
      return [`${kind} ${boss}`];
    });
    expect(new Set(taken).size).toBe(taken.length);
  });

  it('uses every pose it names', () => {
    const used = new Set(
      [...book.scenes.values()].flatMap(({ cast }) =>
        Object.values(cast).flatMap(({ pose }) => pose.map((key) => key.pose)),
      ),
    );
    expect([...book.poses.keys()].filter((pose) => !used.has(pose))).toEqual([]);
  });
});

describe('the check of the scenes file', () => {
  it.each([
    [
      'a pose there is none of',
      (it) => (it.cast = { mech: { pose: [{ at: 0, pose: 'waltz' }] } }),
      /no pose "waltz"/,
    ],
    [
      'times that go back',
      (it) => (it.cast = { mech: { path: [{ at: 0.5 }, { at: 0.2 }] } }),
      /goes back in time/,
    ],
    [
      'a landing that never gives the view back',
      (it) => (it.shots = (it.shots as unknown[]).slice(0, -1)),
      /must go home/,
    ],
    [
      'a cue that ends before it begins',
      (it) => (it.cues = [{ kind: 'jets', at: 0.5, until: 0.4, power: 1 }]),
      /ends before it begins/,
    ],
    [
      'a cue on someone who is not there',
      (it) =>
        (it.cues = [
          { kind: 'flash', at: 0, until: 1, who: 'boss', on: 'feet', reach: 1, strength: 1 },
        ]),
      /not in the scene/,
    ],
    ['a time past the end', (it) => (it.brief = 1.5), /brief/],
    ['a word it does not know', (it) => (it.tempo = 2), /tempo/],
  ] satisfies [string, (scene: Record<string, unknown>) => void, RegExp][])(
    'refuses %s',
    (_, change, says) => {
      expect(() => parseScenes(changed(change))).toThrow(says);
    },
  );

  it('refuses the same id twice', () => {
    const copy = structuredClone(file) as { scenes: unknown[] };
    copy.scenes.push(copy.scenes[0]);
    expect(() => parseScenes(copy)).toThrow(/used twice/);
  });
});
