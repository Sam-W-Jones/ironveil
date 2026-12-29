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
  visit: (sector: number, kind: VisitKind) => void,
): HTMLSelectElement {
  const picker = document.createElement('select');
  picker.setAttribute('aria-label', 'Go to room');
  picker.title = 'Puts you in the first room of that kind. Does nothing in the sandbox.';
  picker.append(new Option('Go to room…', ''));
  sectors.forEach((sector, i) => {
    const group = document.createElement('optgroup');
    group.label = `${i + 1}. ${sector.name}`;
    for (const kind of KINDS) group.append(new Option(kind, `${i} ${kind}`));
    picker.append(group);
  });
  picker.addEventListener('change', () => {
    const [sector, kind] = picker.value.split(' ');
    if (kind) visit(Number(sector), kind as VisitKind);
    // Back to its title, so that the same room can be picked again.
    picker.value = '';
    picker.blur();
  });
  return picker;
}
