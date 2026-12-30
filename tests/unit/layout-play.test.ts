import { describe, expect, it } from 'vitest';
import { fightRooms, TURNS, turnName } from './layoutKit';
import { fightsOf, playLayout, sectorOf } from './layoutPlay';

/** The run bot plays each layout, turned each way (plan, Phase 9): nobody may stand still for ever. */

/** A fight is not meant to take longer than this, even for a bot that does not dodge. */
const LIMIT = 150;
/** No enemy that walks, and no bot, may stay put this long while a fight is on. */
const MOST_STILL = 30;

describe('the bot in each layout', () => {
  it.each(fightRooms.map(({ id }) => [id] as const))(
    'clears a fight in %s, turned each way, and neither it nor an enemy stands still for ever',
    (id) => {
      const [fight] = fightsOf(sectorOf(id), 1);
      for (const turn of TURNS) {
        // Nothing can hurt it, so that a layout that is hard to dodge in cannot hide a layout it cannot get round.
        const result = playLayout(id, turn, fight!, 3, { invulnerable: true, limit: LIMIT });
        const name = `${id} ${turnName(turn)}`;
        expect(result.cleared, name).toBe(true);
        expect(result.seconds, name).toBeLessThan(LIMIT);
        expect(result.enemyStill, name).toBeLessThan(MOST_STILL);
        expect(result.botStill, name).toBeLessThan(MOST_STILL);
      }
    },
    120_000,
  );
});
