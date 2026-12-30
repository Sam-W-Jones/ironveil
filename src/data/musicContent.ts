import * as z from 'zod';
import { ContentError, indexById } from './checks';
import { degreeMidi, LAYERS, MusicDefSchema, type MusicDef } from './musicSchemas';
import musicFile from './music.json';

/** The highest note any layer may play (MIDI 79, about 784 Hz): no bright leads. */
export const HIGHEST_MIDI = 79;

/** Checks the music file: one score for each sector, none for a sector that does not exist, none too high. */
export function parseMusic(
  file: unknown,
  sectors: readonly { id: string }[],
): Map<string, MusicDef> {
  const music = indexById('music.json', z.array(MusicDefSchema), file);
  for (const { id } of sectors) {
    if (!music.has(id)) throw new ContentError(`music.json: sector "${id}" has no music`);
  }
  for (const def of music.values()) {
    if (!sectors.some(({ id }) => id === def.id)) {
      throw new ContentError(`music.json: "${def.id}" is not a sector`);
    }
    for (const layer of LAYERS) {
      for (const bar of def.layers[layer].bars) {
        for (const [, degree] of bar) {
          if (degreeMidi(def, layer, degree) > HIGHEST_MIDI) {
            throw new ContentError(
              `music.json: ${def.id} ${layer} goes above MIDI ${HIGHEST_MIDI}`,
            );
          }
        }
      }
    }
  }
  return music;
}

/** The music shipped with the game. Throws if it is invalid. */
export function loadBuiltInMusic(sectors: readonly { id: string }[]): Map<string, MusicDef> {
  return parseMusic(musicFile, sectors);
}
