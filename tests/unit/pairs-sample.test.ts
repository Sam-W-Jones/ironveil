import { describe, expect, it } from 'vitest';
import { loadBuiltInContent } from '../../src/data/content';
import { Rng } from '../../src/sim/rng';
import { anyMachine, pairTable, STRANGE } from './pairTable';
import { tryOut } from './pairTrial';

/**
 * A few machines of the pairs test, which is every strange part with every
 * other one, with every upgrade and with every head, back part and coupling.
 * The whole table is a minute each of some 1500 machines, which is for a night;
 * this is a sample of it that takes half a minute. Another seed draws another.
 */
const SEED = 12;
const PAIRS = 36;
const WHOLE = 8;
const LENGTHS = { fight: 10, goesOn: 2, open: 3 };

const content = loadBuiltInContent();
const table = pairTable(content);
const rng = new Rng(SEED);

describe('the pairs of the strange parts', () => {
  it('has all of them that a mech can wear', () => {
    expect(table.length).toBeGreaterThan(1500);
    for (const id of STRANGE) {
      const own = table.filter(({ name }) => name.split(/[ +]+/).includes(id));
      // An open frame takes no head and no back part, so it has the fewest.
      expect(own.length, id).toBeGreaterThan(50);
    }
  });

  // Each strange part in its turn, so that a small sample leaves none of them out.
  const pairs = Array.from({ length: PAIRS }, (_, k) => {
    const own = table.filter(({ name }) => name.includes(`: ${STRANGE[k % STRANGE.length]} `));
    return own[rng.int(0, own.length - 1)];
  });
  const whole = Array.from({ length: WHOLE }, () => anyMachine(content, (a, b) => rng.int(a, b)));

  it.each([...pairs, ...whole].map((machine, k) => ({ ...machine, k })))(
    'can fight, be hit, be saved and be played again with $name',
    ({ k, ...machine }) => {
      expect(tryOut(machine, k, LENGTHS).wrong).toEqual([]);
    },
  );
});
