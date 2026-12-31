import type { Content } from '../data/content';
import { PART_FORMS } from '../models';
import { buildingBody } from '../models/body';
import { buildingMachine } from '../models/machine';
import { machineOf, MACHINES } from '../models/machines';
import { buildingDress } from '../models/dress';
import { buildingPart } from '../models/part';
import { breaking } from '../models/shards';
import type { InSteps } from '../models/steps';
import { UNDERS } from '../models/under';
import { makeBody } from './enemyBody';
import { buildingPod } from './scenes/pod';
import { buildingRubble } from './scenes/rubble';
import { JETS_OF, UNDER_OF } from './wear';

/**
 * Everything the content can put on the stage, built a little at a time. A
 * shape is built the first time it is needed and kept, which takes up to a
 * quarter of a second: too long for the moment an enemy appears. The stage
 * spends a little of every frame on these when the game starts instead. Then
 * it breaks each boss into its `pieces`, for when one comes apart.
 */
export function* shapesToBuild(content: Content, pieces: number): InSteps<void> {
  // A landing in the first sector or the next may bring these.
  yield* buildingPod();
  yield* buildingRubble();
  for (const { model } of content.enemies.values()) {
    const machine = machineOf(model);
    if (machine) yield* buildingMachine(MACHINES[machine]);
    // One that is a mech wears parts, which are all built below.
  }
  for (const { model } of content.parts.values()) {
    const under = 'gait' in model ? UNDER_OF[model.gait] : undefined;
    if (under) yield* buildingMachine(UNDERS[under]);
    else if ('gait' in model) yield* buildingBody(model.frame, JETS_OF[model.gait]);
    else if ('frame' in model) yield* buildingBody(model.frame);
    else yield* buildingPart(PART_FORMS[model.form].model);
    if ('dress' in model && model.dress) yield* buildingDress(model.dress);
  }
  for (const def of content.enemies.values()) {
    if (def.rank !== 'boss') continue;
    const machine = machineOf(def.model);
    const pair = machine && MACHINES[machine].second ? [false, true] : [false];
    for (const second of pair) {
      // One that is never drawn: the pieces are kept with the shapes, which every copy shares.
      const body = makeBody(def, content, { shadow: false, decals: false }, second);
      // As it stands in its last phase, when it may have lost its plate.
      body.land({
        x: 0,
        z: 0,
        yaw: 0,
        aim: 0,
        rooted: false,
        crouch: 0,
        stance: def.phases.length,
      });
      yield;
      yield* breaking(body.root, Math.round(pieces / pair.length));
      body.dispose();
    }
  }
}

/** Does as much of the work as fits in `ms`, and at least one step of it. Returns whether any is left. */
export function workFor(work: InSteps<void>, ms: number): boolean {
  const until = performance.now() + ms;
  do {
    if (work.next().done) return false;
  } while (performance.now() < until);
  return true;
}
