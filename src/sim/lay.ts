/** Fields read without knowing which they are. */
export type Loose = Record<string, unknown>;

/** Lays `over` on `under`, in place and as deep as it goes. A null takes the field away. */
export function layOn(under: Loose, over: Readonly<Loose>): void {
  for (const [key, value] of Object.entries(over)) {
    const old = under[key];
    if (value === null) delete under[key];
    else if (isFields(value) && isFields(old)) layOn(old, value);
    else under[key] = structuredClone(value);
  }
}

const isFields = (value: unknown): value is Loose =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
