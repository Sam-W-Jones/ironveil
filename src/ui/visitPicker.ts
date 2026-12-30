import type { SectorDef } from '../data/schemas';

/** The kinds of room worth going straight to, in the order a sector meets them. */
const KINDS = ['start', 'fight', 'elite', 'bay', 'boss'] as const;
export type VisitKind = (typeof KINDS)[number];

/**
 * A picker that puts the mech straight into a room of a run, so that a boss
 * or a salvage bay can be tried without playing up to it.
 */
export function visitPicker(
  sectors: readonly SectorDef[],
  visit: (sector: number, kind: VisitKind, nth: number) => void,
): HTMLSelectElement {
  const picker = document.createElement('select');
  picker.setAttribute('aria-label', 'Go to room');
  picker.title = 'Puts you in that room. Fights go from easy to hard. Does nothing in the sandbox.';
  picker.append(new Option('Go to room…', ''));
  sectors.forEach((sector, i) => {
    const group = document.createElement('optgroup');
    group.label = `${i + 1}. ${sector.name}`;
    for (const kind of KINDS) {
      group.append(new Option(kind, `${i} ${kind}`));
      for (let n = 2; kind === 'fight' && n <= sector.fights; n++) {
        group.append(new Option(`fight ${n}`, `${i} fight ${n}`));
      }
    }
    picker.append(group);
  });
  picker.addEventListener('change', () => {
    const [sector, kind, nth = 1] = picker.value.split(' ');
    if (kind) visit(Number(sector), kind as VisitKind, Number(nth) - 1);
    // Back to its title, so that the same room can be picked again.
    picker.value = '';
    picker.blur();
  });
  return picker;
}
