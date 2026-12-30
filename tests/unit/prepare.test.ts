import { describe, expect, it } from 'vitest';
import { tuning } from '../../src/config/tuning';
import { loadBuiltInContent } from '../../src/data/content';
import { PART_FORMS, partShapes } from '../../src/models';
import { buildingPart } from '../../src/models/part';
import { breaking } from '../../src/models/shards';
import { finish, type InSteps } from '../../src/models/steps';
import { makeBody } from '../../src/stage/enemyBody';
import { shapesToBuild, workFor } from '../../src/stage/prepare';

/** The shape and the shading of a part. */
const numbers = (part: ReturnType<typeof partShapes>): number[][] =>
  [part.main, ...part.subs.map(({ shape }) => shape)].map(({ geometry }) => [
    ...geometry.getAttribute('position').array.slice(0, 300),
    ...geometry.getAttribute('shade').array,
  ]);

describe('building shapes a little at a time', () => {
  it('stops many times on the way to a part', () => {
    const work = buildingPart({ ...PART_FORMS['rail-rifle'].model });
    let stops = 0;
    while (!work.next().done) stops += 1;
    expect(stops).toBeGreaterThan(10);
  });

  it('makes the same shape as building it at once, even with another built in between', () => {
    const { model } = PART_FORMS['rail-rifle'];
    const slow = buildingPart({ ...model });
    for (let i = 0; i < 12; i++) slow.next();
    const atOnce = partShapes({ ...model });
    expect(numbers(finish(slow))).toEqual(numbers(atOnce));
  });

  it('keeps the one already in use when a part was needed half way', () => {
    const model = { ...PART_FORMS['needle-carbine'].model };
    const slow = buildingPart(model);
    slow.next();
    const inUse = partShapes(model);
    expect(finish(slow)).toBe(inUse);
    expect(partShapes(model)).toBe(inUse);
  });

  it('gives each frame at least one step, and no more than its time', () => {
    let steps = 0;
    const work = (function* (): InSteps<void> {
      for (; steps < 3; steps++) yield;
    })();
    expect(workFor(work, 0)).toBe(true);
    expect(steps).toBe(0);
    expect(workFor(work, 0)).toBe(true);
    expect(steps).toBe(1);
    expect(workFor(work, 1000)).toBe(false);
  });

  it('has every shape the content can put on the stage ready by the end', () => {
    const content = loadBuiltInContent();
    finish(shapesToBuild(content, tuning.fall.pieces));
    for (const { model } of content.parts.values()) {
      if (!('form' in model)) continue;
      expect(buildingPart(PART_FORMS[model.form].model).next().done, model.form).toBe(true);
    }
    // A boss breaks into the very same pieces, so there is nothing left to cut when it dies.
    for (const def of content.enemies.values()) {
      if (def.rank !== 'boss') continue;
      const [once, again] = [0, 0].map(() => {
        const { root } = makeBody(def, content, { decals: false });
        return finish(breaking(root, tuning.fall.pieces)).map(({ shards }) => shards);
      });
      once!.forEach((shards, i) => expect(shards).toBe(again![i]));
    }
  });
});
