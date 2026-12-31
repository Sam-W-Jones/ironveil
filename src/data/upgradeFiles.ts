import backs from './upgrades/backs.json';
import cores from './upgrades/cores.json';
import guns from './upgrades/guns.json';
import heads from './upgrades/heads.json';
import legs from './upgrades/legs.json';
import melee from './upgrades/melee.json';
import otherArms from './upgrades/other-arms.json';

/**
 * Every upgrade as the files in src/data/upgrades have them, unchecked. There
 * is a file for each kind of part, and three for the arms, so that several people
 * can write them at once.
 */
export const upgradeFiles: readonly unknown[] = [
  ...cores,
  ...legs,
  ...guns,
  ...otherArms,
  ...melee,
  ...heads,
  ...backs,
];
