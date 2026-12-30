import { parseContent, type Content } from '../../src/data/content';
import { DEFAULT_BUILD_ID, type Build } from '../../src/sim/build';
import { ModFiles } from './modFiles';

/**
 * The shipped content and two cores that change what a slot takes: `four`,
 * which gives the head and the back to arms, and `three`, which gives the right
 * arm and the head to back parts.
 */
export function oddContent(): Content {
  const files = new ModFiles();
  const plain = files.parts.find(({ id }) => id === 'fission-core')!;
  const core = { ...plain, powerSupply: 20, heatCapacity: 1000 };
  files.parts.push(
    { ...core, id: 'four', takes: { head: 'arm', back: 'arm' } },
    { ...core, id: 'three', takes: { rightArm: 'back', head: 'back' } },
  );
  return parseContent(files.all());
}

const EMPTY = { leftArm: null, rightArm: null, head: null, back: null };

/** A build on one of them, with these parts and nothing else but the starting legs. */
export const oddBuild = (content: Content, core: string, parts: Partial<Build>): Build => ({
  ...content.builds.get(DEFAULT_BUILD_ID)!.slots,
  ...EMPTY,
  core,
  ...parts,
});
