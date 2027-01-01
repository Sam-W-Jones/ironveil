import type { CueOf, SceneDef } from './sceneSchemas';
import { isHome } from './sceneContent';

/**
 * How long a scene has to give you to see it. A shot shorter than this is a
 * flicker, and words that go sooner than this are not read: a test holds
 * every scene to both, as it is first shown and as it is shown in brief.
 */

/** The least a shot lasts, in seconds, unless it says that it is a blow. */
export const LEAST_SHOT = 1.4;
/** And the least the camera takes on its way back to play, which is one move over what you have seen. */
export const LEAST_HOME = 1.2;

/** How long words stay up, in seconds: some time to notice them, and more for each letter. */
export const readFor = (text: string): number => Math.max(2.4, 1.2 + 0.08 * text.length);

/** How long each shot of a scene is on the screen, in seconds, of a showing that begins `from` of the way in and lasts `seconds` in all. */
export function shotTimes(
  { shots }: SceneDef,
  seconds: number,
  from = 0,
): { readonly blow: boolean; readonly home: boolean; readonly lasts: number }[] {
  return shots.flatMap((shot, i) => {
    const until = shots[i + 1]?.at ?? 1;
    const lasts = (until - Math.max(from, shot.at)) * seconds;
    const home = isHome(shot);
    return lasts > 0 ? [{ blow: !home && shot.blow, home, lasts }] : [];
  });
}

/** How long the words of a caption are up in such a showing, in seconds. */
export const captionTime = ({ at, until }: CueOf<'caption'>, seconds: number, from = 0): number =>
  (until - Math.max(from, at)) * seconds;
