import { expect, test } from 'playwright/test';
import { SLOT_NAMES } from '../../src/sim/build';
import { freeze, near, rgb, slotMarkAt, start, state, tuning, unfreeze } from './game';

/** The two presets the Phase 2 plan sets out, and what each should start with. */
const PRESETS = {
  light: {
    build: {
      core: 'fission-core',
      legs: 'hover-legs',
      leftArm: 'beam-cutter',
      rightArm: 'autocannon',
      head: null,
      back: 'pulse',
    },
    guns: ['beam-cutter', 'autocannon'],
    scanner: false,
    // One over what hover legs carry.
    speedShare: 0.96,
  },
  heavy: {
    build: {
      core: 'overclocked-core',
      legs: 'biped-legs',
      leftArm: 'charge-lance',
      rightArm: 'scattergun',
      head: 'scanner',
      back: 'pulse',
    },
    guns: ['charge-lance', 'scattergun'],
    scanner: true,
    // Six over what biped legs carry.
    speedShare: 0.76,
  },
} as const;

for (const [id, want] of Object.entries(PRESETS)) {
  test(`?build=${id} starts with the ${id} preset, and the HUD's slot marks show it`, async ({
    page,
  }) => {
    const errors = await start(page, `&build=${id}`);
    await freeze(page);
    const now = await state(page);
    expect(now.build).toEqual(want.build);
    expect([now.mech.guns.leftArm?.patternId, now.mech.guns.rightArm?.patternId]).toEqual(
      want.guns,
    );
    expect(now.mech.speedShare).toBeCloseTo(want.speedShare);
    expect(now.pulse).not.toBeNull();
    expect(now.warnings !== null, 'whether the scanner is on').toBe(want.scanner);
    // The stage draws every fitted part as working.
    expect(
      now.picture.fight.mech.dark.filter((slot) => want.build[slot] !== null),
      'fitted parts drawn dark',
    ).toEqual([]);
    // A lit mark for each part fitted, and only an outline for an empty slot.
    for (const [i, slot] of SLOT_NAMES.entries()) {
      const fitted = want.build[slot] !== null;
      const lit = near(await slotMarkAt(page, i), rgb(tuning.hud.slotColor));
      expect(lit, `${slot} ${fitted ? 'fitted' : 'empty'}`).toBe(fitted);
    }
    await unfreeze(page);
    expect(errors).toEqual([]);
  });
}
