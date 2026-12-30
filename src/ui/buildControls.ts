import type { Content } from '../data/content';
import {
  isRequired,
  SLOT_NAMES,
  slotKinds,
  type Build,
  type PartKind,
  type SlotName,
} from '../sim/build';
import { plainId, upgradedId } from '../sim/madeParts';
import { USUAL_KINDS } from '../sim/slots';
import { el, row } from './dom';

/** The parts in the mech's six slots, for the panel to show and change. */
export interface BuildHost {
  /** The mech's build now, or undefined before the game has started. */
  build(): Build | undefined;
  /** Puts a part in a slot, or empties it with null. A part that does not fit is ignored. */
  setPart(slot: SlotName, id: string | null): void;
  /** Brings back every part and pip the mech has lost. */
  repair(): void;
}

export interface BuildControls {
  /** The heading and one row per slot. */
  readonly elements: HTMLElement[];
  /** Shows the build as it is now, but leaves alone a picker in use. */
  sync(): void;
}

/** What an empty slot's option holds. */
const EMPTY = '';

/**
 * A picker for each of the mech's slots, listing every part of the kind that
 * slot takes with the core it has now, each followed by its upgraded ones, and
 * a button to repair the mech. The core and legs cannot be emptied; the other
 * slots can.
 */
export function buildControls(content: Content, host: BuildHost): BuildControls {
  const pickers = SLOT_NAMES.map((slot) => {
    const select = el('select');
    select.setAttribute('aria-label', `build.${slot}`);
    select.addEventListener('change', () => {
      host.setPart(slot, select.value === EMPTY ? null : select.value);
      // Let go of the picker, so the movement keys reach the game again.
      select.blur();
      sync();
    });
    return { slot, select, kind: null as PartKind | null };
  });

  /** Fills a picker with what its slot takes. */
  const list = (select: HTMLSelectElement, slot: SlotName, kind: PartKind): void => {
    const ids = [...content.parts.values()]
      .filter((part) => part.slot === kind)
      .flatMap((part) => {
        const upgrades = content.upgradesOf.get(plainId(part)) ?? [];
        return [part.id, ...upgrades.map((up) => upgradedId(part.id, up.id))];
      });
    const empty = isRequired(slot) ? [] : [el('option', { value: EMPTY, textContent: 'empty' })];
    select.replaceChildren(
      ...empty,
      ...ids.map((id) => el('option', { value: id, textContent: id })),
    );
  };

  const sync = (): void => {
    const build = host.build();
    const kinds = build ? slotKinds(build, content.parts) : USUAL_KINDS;
    for (const picker of pickers) {
      const { slot, select } = picker;
      if (picker.kind !== kinds[slot]) list(select, slot, (picker.kind = kinds[slot]));
      if (build && document.activeElement !== select) select.value = build[slot] ?? EMPTY;
    }
  };
  sync();

  const repair = el('button', {
    type: 'button',
    textContent: 'Repair all',
    title: 'Brings back every offline part and lost pip. A mech that is down still resets.',
  });
  repair.addEventListener('click', () => host.repair());

  return {
    elements: [
      el('h2', {
        textContent: 'Build',
        title: 'The part in each slot. The room resets to this build too.',
      }),
      ...pickers.map(({ slot, select }) => row(slot, `build.${slot}`, select)),
      el('div', { className: 'actions' }, repair),
    ],
    sync,
  };
}
