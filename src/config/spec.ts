/**
 * How each tuning value is described, so the debug panel can build the right
 * control for it. tuning.ts lists every value once, with its range, and the
 * plain values the game reads are derived from that list.
 */

/** A number the debug panel shows as a slider from min to max. */
export interface NumberSpec {
  readonly kind: 'number';
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  /** Shown after the value, for example 'px' or 'ms'. */
  readonly unit: string;
}

/** A colour, as #rrggbb, that the debug panel shows as a colour picker. */
export interface ColorSpec {
  readonly kind: 'color';
  readonly value: string;
}

/** A value the debug panel shows but cannot change while the game runs. */
export interface FixedSpec<T extends number | string = number | string> {
  readonly kind: 'fixed';
  readonly value: T;
}

/** One of a few names, that the debug panel shows as a list to pick from. */
export interface ChoiceSpec<T extends string = string> {
  readonly kind: 'choice';
  readonly value: T;
  readonly options: readonly T[];
}

export type Spec = NumberSpec | ColorSpec | FixedSpec | ChoiceSpec;
export type SpecGroups = Readonly<Record<string, Readonly<Record<string, Spec>>>>;

export const num = (
  value: number,
  min: number,
  max: number,
  step: number,
  unit = '',
): NumberSpec => ({
  kind: 'number',
  value,
  min,
  max,
  step,
  unit,
});

export const color = (value: string): ColorSpec => ({ kind: 'color', value });

export const fixed = <T extends number | string>(
  value: T,
): FixedSpec<T extends number ? number : string> => ({
  kind: 'fixed',
  value: value as T extends number ? number : string,
});

export const choice = <T extends string>(
  value: NoInfer<T>,
  options: readonly T[],
): ChoiceSpec<T> => ({ kind: 'choice', value, options });

type ValueOf<S> = S extends NumberSpec
  ? number
  : S extends ColorSpec
    ? string
    : S extends FixedSpec<infer T> | ChoiceSpec<infer T extends string>
      ? T
      : never;

/** The plain values described by a set of specs, grouped the same way. */
export type Values<G extends SpecGroups> = {
  -readonly [Group in keyof G]: { -readonly [Key in keyof G[Group]]: ValueOf<G[Group][Key]> };
};

/** Builds a fresh object of plain values from a set of specs. */
export function valuesOf<G extends SpecGroups>(spec: G): Values<G> {
  const groups: Record<string, Record<string, number | string>> = {};
  for (const [group, entries] of Object.entries(spec)) {
    const values: Record<string, number | string> = {};
    for (const [key, entry] of Object.entries(entries)) values[key] = entry.value;
    groups[group] = values;
  }
  return groups as Values<G>;
}
