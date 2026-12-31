import type { NumberSpec, SpecGroups } from '../config/spec';
import { el, row } from './dom';

export type LiveValues = Record<string, Record<string, number | string>>;

export interface TuningControls {
  readonly elements: HTMLElement[];
  /** Shows the values that something else has changed since, such as the settings screen. */
  sync(): void;
}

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
): TuningControls {
  const syncs: (() => void)[] = [];
  const elements = Object.entries(spec).map(([group, entries]) => {
    const values = live[group]!;
    const rows = Object.entries(entries).map(([key, entry]) => {
      const name = `${group}.${key}`;
      const readout = el('span', { className: 'value' });
      let control: HTMLElement;
      let input: HTMLInputElement | null = null;
      let show = (): void => undefined;

      if (entry.kind === 'number') {
        const slider = el('input', {
          type: 'range',
          min: String(entry.min),
          max: String(entry.max),
          step: String(entry.step),
          value: String(values[key]),
        });
        show = () => (readout.textContent = format(Number(slider.value), entry));
        slider.addEventListener('input', () => {
          values[key] = Number(slider.value);
          changed();
        });
        control = input = slider;
      } else if (entry.kind === 'color') {
        const picker = el('input', { type: 'color', value: String(values[key]) });
        show = () => (readout.textContent = picker.value);
        picker.addEventListener('input', () => {
          values[key] = picker.value;
          changed();
        });
        control = input = picker;
      } else {
        control = el('span', { className: 'fixed', textContent: String(entry.value) });
      }

      control.setAttribute('aria-label', name);
      const line = row(key, name, control, readout);
      // The value last shown, and not what the input holds: a slider rounds to its step.
      let shown = values[key];
      const mark = () => {
        shown = values[key];
        show();
        line.classList.toggle('changed', values[key] !== defaults[group]![key]);
      };
      const changed = () => {
        mark();
        onChange();
      };
      mark();
      syncs.push(() => {
        if (!input || values[key] === shown || input === document.activeElement) return;
        input.value = String(values[key]);
        mark();
      });
      return line;
    });
    return el('details', { open: true }, el('summary', { textContent: group }), ...rows);
  });
  return { elements, sync: () => syncs.forEach((sync) => sync()) };
}

/** Shows a slider's value with as many decimals as its step, plus its unit. */
function format(value: number, spec: NumberSpec): string {
  const decimals = (String(spec.step).split('.')[1] ?? '').length;
  return `${value.toFixed(decimals)} ${spec.unit}`.trim();
}
