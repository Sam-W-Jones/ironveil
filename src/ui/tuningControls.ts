import type { NumberSpec, SpecGroups } from '../config/spec';
import { el, row } from './dom';

export type LiveValues = Record<string, Record<string, number | string>>;

/**
 * One collapsible group per tuning group, with a control for each value:
 * a slider for numbers, a colour picker for colours, and plain text for
 * values that cannot change while the game runs. Changes write straight into
 * the live values, which the game reads every frame.
 */
export function tuningControls(
  spec: SpecGroups,
  live: LiveValues,
  defaults: LiveValues,
  onChange: () => void,
): HTMLElement[] {
  return Object.entries(spec).map(([group, entries]) => {
    const values = live[group]!;
    const rows = Object.entries(entries).map(([key, entry]) => {
      const name = `${group}.${key}`;
      const readout = el('span', { className: 'value' });
      let control: HTMLElement;

      if (entry.kind === 'number') {
        const input = el('input', {
          type: 'range',
          min: String(entry.min),
          max: String(entry.max),
          step: String(entry.step),
          value: String(values[key]),
        });
        const show = () => (readout.textContent = format(Number(input.value), entry));
        input.addEventListener('input', () => {
          values[key] = Number(input.value);
          show();
          changed();
        });
        show();
        control = input;
      } else if (entry.kind === 'color') {
        const input = el('input', { type: 'color', value: String(values[key]) });
        input.addEventListener('input', () => {
          values[key] = input.value;
          readout.textContent = input.value;
          changed();
        });
        readout.textContent = input.value;
        control = input;
      } else {
        control = el('span', { className: 'fixed', textContent: String(entry.value) });
      }

      control.setAttribute('aria-label', name);
      const line = row(key, name, control, readout);
      const markChanged = () =>
        line.classList.toggle('changed', values[key] !== defaults[group]![key]);
      const changed = () => {
        markChanged();
        onChange();
      };
      markChanged();
      return line;
    });
    return el('details', { open: true }, el('summary', { textContent: group }), ...rows);
  });
}

/** Shows a slider's value with as many decimals as its step, plus its unit. */
function format(value: number, spec: NumberSpec): string {
  const decimals = (String(spec.step).split('.')[1] ?? '').length;
  return `${value.toFixed(decimals)} ${spec.unit}`.trim();
}
