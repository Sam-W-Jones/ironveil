/**
 * What a surface is, which decides its colour and finish. Every vertex
 * carries its role as an index into this list, so that one mesh can hold all
 * of them and still draw in one call. `decal` and `ink` are light and dark
 * lettering, which only decals use.
 */
export const ROLES = [
  /** Plain armour. */
  'base',
  /** Frame, joints and recesses. */
  'dark',
  /** The brightest armour: a chest plate. */
  'plate',
  /** A part's own armour, pale when the part is selected. */
  'light',
  /** The panels that turn orange when the part is selected. */
  'accent',
  /** Bare metal: bolts, pistons and barrels. */
  'steel',
  /** Light from inside: unlit until the part is selected or made to glow. */
  'glow',
  /** A head's eye: lit whenever the part is working. */
  'eye',
  'decal',
  'ink',
] as const;

export type Role = (typeof ROLES)[number];

/** A role's place in `ROLES`, as the vertices carry it. */
export const roleIndex = (role: Role): number => ROLES.indexOf(role);
