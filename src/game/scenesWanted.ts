import type { Settings } from '../save/settings';

/**
 * Whether cutscenes play: the setting says. ?scenes=0 in the address leaves
 * them out whatever it says, as nearly all of the browser tests do.
 */
export const scenesWanted = (
  { cutscenes }: Pick<Settings, 'cutscenes'>,
  query: URLSearchParams,
): boolean => cutscenes && query.get('scenes') !== '0';
