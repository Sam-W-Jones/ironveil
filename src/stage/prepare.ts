import type { Content } from '../data/content';
import { bodyShapes, PART_FORMS, partShapes } from '../models';
import { machineShapes } from '../models/machine';
import { MACHINES } from '../models/machines';

/**
 * Everything the content can put on the stage, one piece of building at a
 * time. A shape is built the first time it is needed and kept, which takes up
 * to a tenth of a second or so: too long for the moment an enemy appears.
 * The stage does one of these a frame when the game starts instead.
 */
export function* shapesToBuild(content: Content): Generator<void> {
  for (const { model } of content.enemies.values()) {
    machineShapes(MACHINES[model.machine]);
    yield;
  }
  for (const { model } of content.parts.values()) {
    if ('frame' in model) bodyShapes(model.frame);
    else partShapes(PART_FORMS[model.form].model);
    yield;
  }
}
