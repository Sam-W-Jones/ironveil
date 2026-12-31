import { expect, type Locator, type Page } from 'playwright/test';
import mods from '../../src/data/mods.json' with { type: 'json' };
import parts from '../../src/data/parts.json' with { type: 'json' };
import type { TestState } from '../../src/game/testHook';
import { SLOT_NAMES, USUAL_KINDS, type SlotName } from '../../src/sim/slots';
import { quietRoom, state, waitSteps } from './game';

/**
 * Shared by the refit bay's browser tests: opening it, finding its words,
 * and working out from the game's state what those words should be. The
 * expectations are worked out here from parts.json and the state alone, not
 * with the game's own code, so the bay is checked against something else.
 */

/** The slot names as the bay shows them. */
const SLOT_LABEL: Readonly<Record<SlotName, string>> = {
  core: 'Core',
  legs: 'Legs',
  leftArm: 'Left arm',
  rightArm: 'Right arm',
  head: 'Head',
  back: 'Back',
};

const PLAIN = new Map(parts.map((part) => [part.id, part]));

/**
 * A part by id. One with a modifier is worked out from its plain part and the
 * modifier, as `base+mod`: the same slot, a name led by the modifier's, and
 * its power changed by what the modifier adds to it. One with an upgrade, as
 * `base+mod^upgrade`, has the name the bay gives it, which leaves that out.
 */
const PART = {
  get(id: string): { slot: string; name: string; powerDraw: number } | undefined {
    const [baseId, modId] = id.split('^')[0]!.split('+');
    const base = PLAIN.get(baseId!);
    if (!base) return undefined;
    const draw = 'powerDraw' in base ? (base.powerDraw ?? 0) : 0;
    if (modId === undefined) return { slot: base.slot, name: base.name, powerDraw: draw };
    const mod = mods.find((entry) => entry.id === modId);
    if (!mod) return undefined;
    const more = mod.effects.find((effect) => effect.stat === 'powerDraw');
    const name = `${mod.name} ${base.name.charAt(0).toLowerCase()}${base.name.slice(1)}`;
    return {
      slot: base.slot,
      name,
      powerDraw: draw + ((more as { add?: number } | undefined)?.add ?? 0),
    };
  },
};
/** The kind of part a part is, for one with a modifier too. */
export const kindOf = (id: string): string => PART.get(id)!.slot;
export const nameOf = (id: string): string => PART.get(id)?.name ?? id;
const drawOf = (id: string | null): number => (id === null ? 0 : (PART.get(id)?.powerDraw ?? 0));
const two = (n: number): string => String(n).padStart(2, '0');

/** The bay's controls and words, found as a reader of the page would. */
export function bayOf(page: Page) {
  const part = page.getByRole('region', { name: 'Selected part' });
  const slots = page.getByRole('navigation', { name: 'Part slots' }).getByRole('button');
  return {
    close: page.getByRole('button', { name: 'Close the bay' }),
    equip: page.getByRole('button', { name: /^EQUIP(PED)?$/ }),
    remove: page.getByRole('button', { name: 'Remove the fitted part' }),
    previous: page.getByRole('button', { name: 'Previous part' }),
    next: page.getByRole('button', { name: 'Next part' }),
    slots,
    slot: (i: number): Locator => slots.nth(i),
    current: slots.and(page.locator('[aria-current="true"]')),
    name: part.getByRole('heading', { level: 2 }),
    position: part.getByText(/^\d\d \/ \d\d/),
    note: part.locator('.bay-note'),
    /** Why a part is refused: a row of its own. */
    refusal: part.locator('.bay-refusal'),
  };
}

/** Drops a part at your feet from the panel, and returns its id on the floor. */
export async function dropAtFeet(page: Page): Promise<number> {
  const before = (await state(page)).salvage.length;
  await page.getByRole('button', { name: 'Drop part' }).click();
  await expect.poll(async () => (await state(page)).salvage.length).toBe(before + 1);
  return (await state(page)).salvage.at(-1)!.id;
}

/** A room to itself, then a part at your feet, and the bay open on it and fully up. */
export async function openBayOnDrop(page: Page): Promise<number> {
  await quietRoom(page);
  const id = await dropAtFeet(page);
  await openBay(page);
  expect((await state(page)).refit?.salvageId).toBe(id);
  return id;
}

/** Presses E and waits until the bay is open and has finished fading up. */
export async function openBay(page: Page): Promise<void> {
  await page.keyboard.press('KeyE');
  await bayUp(page);
}

/** Waits until the bay is open and has finished fading up. */
export async function bayUp(page: Page): Promise<void> {
  await expect.poll(async () => (await state(page)).refit).not.toBeNull();
  await expect.poll(async () => (await state(page)).picture.showing).toBe('bay');
  await expect(page.locator('#bay > .bay')).toHaveCSS('opacity', '1');
}

/** Waits until the bay has gone: the game is back, and its words are out of the page. */
export async function bayClosed(page: Page): Promise<void> {
  await expect.poll(async () => (await state(page)).refit).toBeNull();
  await expect.poll(async () => (await state(page)).picture.showing).toBe('fight');
  await expect(bayOf(page).close).toHaveCount(0);
}

/** One part the bay can show for a slot: the fitted one has no floor id. */
export interface Listed {
  readonly partId: string;
  readonly id: number | null;
}

/** The kind of part a slot takes, which the core may change. */
function kindIn({ build }: TestState, slot: SlotName): string {
  const core = PLAIN.get(build.core.split(/[+^]/)[0]) as { takes?: Record<string, string> };
  return core.takes?.[slot] ?? USUAL_KINDS[slot];
}

/** What lies on the floor for a slot, oldest first: then what it usually takes, if the core gives that kind no slot at all. */
function onFloorFor(now: TestState, slot: SlotName): TestState['salvage'] {
  const ofKind = (kind: string) =>
    now.salvage.filter(({ partId }) => PART.get(partId)?.slot === kind);
  const usual = USUAL_KINDS[slot];
  const homeless = SLOT_NAMES.every((each) => kindIn(now, each) !== usual);
  return homeless ? [...ofKind(kindIn(now, slot)), ...ofKind(usual)] : ofKind(kindIn(now, slot));
}

/** The parts the bay browses for a slot: the one fitted, then those on the floor. */
export function listFor(now: TestState, slot: SlotName): Listed[] {
  const floor = onFloorFor(now, slot).map(({ partId, id }) => ({ partId, id }));
  const fitted = now.build[slot];
  return fitted === null ? floor : [{ partId: fitted, id: null }, ...floor];
}

/** The part the open bay should be showing, or null for an empty slot with nothing for it. */
export function shownNow(now: TestState): Listed | null {
  if (!now.refit) throw new Error('the bay is not open');
  const { selected, salvageId } = now.refit;
  return listFor(now, selected).find((listed) => listed.id === salvageId) ?? null;
}

/** The ids the bay should walk through for the picked slot, in order: null is the fitted part. */
export function browseOrder(now: TestState): (number | null)[] {
  if (!now.refit) throw new Error('the bay is not open');
  const ids = listFor(now, now.refit.selected).map((listed) => listed.id);
  return ids.length === 0 ? [null] : ids;
}

/** Presses a key, and waits for the open bay to have taken it (its state to change). */
export async function pressAndWait(page: Page, key: string, before: TestState): Promise<TestState> {
  await page.keyboard.press(key);
  await expect
    .poll(async () => JSON.stringify(await changeable(page)))
    .not.toBe(JSON.stringify(changeableOf(before)));
  return state(page);
}

const changeableOf = (now: TestState) => ({
  refit: now.refit,
  build: now.build,
  floor: now.salvage,
});
const changeable = async (page: Page) => changeableOf(await state(page));

/**
 * Steps through the picked slot's parts, as the right arrow does, until the
 * bay shows the part on the floor with this id.
 */
export async function browseTo(page: Page, id: number): Promise<void> {
  for (let tries = 0; tries < 30; tries++) {
    const now = await state(page);
    if (now.refit?.salvageId === id) return;
    await pressAndWait(page, 'ArrowRight', now);
  }
  throw new Error(`the bay never showed part ${id}`);
}

/** Checks everything the bay says against what the game has. */
export async function expectWords(page: Page): Promise<void> {
  const now = await state(page);
  const { refit, build, mech } = now;
  if (!refit) throw new Error('the bay is not open');
  const bay = bayOf(page);

  // The six slots, all read at once: their names and parts, and what lies on the floor for each.
  const lines = SLOT_NAMES.map((slot) => {
    const fitted = build[slot];
    const onFloor = onFloorFor(now, slot);
    const floor = onFloor.length > 0 ? `.*${onFloor.length} on the floor` : '(?!.*on the floor)';
    const name = fitted === null ? 'Empty' : nameOf(fitted);
    return new RegExp(`^\\d${SLOT_LABEL[slot]}${name}${floor}`);
  });
  await expect(bay.slots).toHaveText(lines);
  // The slot picked is the one marked as current, and only that one.
  await expect(bay.current).toHaveCount(1);
  await expect(bay.current).toContainText(SLOT_LABEL[refit.selected]);

  // The part shown, and where it stands in the list.
  const shown = shownNow(now);
  const list = listFor(now, refit.selected);
  await expect(bay.name).toHaveText(shown ? nameOf(shown.partId) : 'Empty');
  if (shown) {
    const at = list.findIndex((listed) => listed.id === shown.id) + 1;
    await expect(bay.position).toContainText(`${two(at)} / ${two(list.length)}`);
  }
  // With one part or none, there is nothing to step to, and the arrows look it.
  if (shown && list.length > 1) await expect(bay.next).not.toHaveClass(/\boff\b/);
  else await expect(bay.next).toHaveClass(/\boff\b/);

  // Only an optional part that is fitted can be removed, and only while it is the one shown.
  const isFitted = shown !== null && shown.id === null;
  const removable = isFitted && !['core', 'legs'].includes(refit.selected);
  await expect(bay.remove).toHaveCount(removable ? 1 : 0);

  // The equip button, and the line under it.
  if (!shown) {
    await expect(bay.equip).toBeDisabled();
    await expect(bay.note).toHaveText('Nothing on the floor fits here.');
  } else if (shown.id === null) {
    await expect(bay.equip).toHaveText('EQUIPPED');
    await expect(bay.equip).toBeDisabled();
  } else {
    const fitted = build[refit.selected];
    const short = Math.ceil(
      mech.budget.powerDraw -
        drawOf(fitted) +
        drawOf(shown.partId) -
        mech.budget.powerSupply -
        1e-9,
    );
    await expect(bay.equip).toHaveText('EQUIP');
    if (short > 0) {
      await expect(bay.equip).toBeDisabled();
      await expect(bay.refusal).toHaveText(`Needs ${short} more power`);
      await expect(bay.note).toHaveText('');
    } else {
      await expect(bay.equip).toBeEnabled();
      const item = now.salvage.find((salvage) => salvage.id === shown.id);
      const notes = [
        ...(fitted === null ? [] : [`Replaces ${nameOf(fitted)}`]),
        ...(item?.offline ? ['Fits offline'] : []),
        // A gun you have just taken off is the one shown.
        ...(build.leftArm === null && build.rightArm === null
          ? [kindIn(now, refit.selected) === 'arm' ? 'No weapon fitted' : 'No weapon']
          : []),
      ];
      await expect(bay.note).toHaveText(notes.join(' · '));
    }
  }
}

/** Holds the simulation for a few steps while the bay is open, and returns the state after. */
export const letStepsPass = (page: Page): Promise<TestState> => waitSteps(page, 12);
