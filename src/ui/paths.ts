/** A route to one value inside nested objects and arrays, such as ['cover', 2, 'x']. */
export type Path = readonly (string | number)[];

/** Every number inside a value, as paths, in the order the value lists them. */
export function numericPaths(value: unknown, prefix: Path = []): Path[] {
  if (typeof value === 'number') return [prefix];
  if (Array.isArray(value)) return value.flatMap((item, i) => numericPaths(item, [...prefix, i]));
  if (value !== null && typeof value === 'object') {
    return Object.entries(value).flatMap(([key, item]) => numericPaths(item, [...prefix, key]));
  }
  return [];
}

export function getPath(value: unknown, path: Path): unknown {
  let current = value;
  for (const key of path) {
    if (current === null || typeof current !== 'object') return undefined;
    current = (current as Record<string | number, unknown>)[key];
  }
  return current;
}

/** Sets the value at a path that already exists. */
export function setPath(value: object, path: Path, newValue: unknown): void {
  if (path.length === 0) throw new Error('setPath needs a non-empty path');
  const parent = getPath(value, path.slice(0, -1));
  if (parent === null || typeof parent !== 'object') {
    throw new Error(`No value at ${path.join('.')}`);
  }
  (parent as Record<string | number, unknown>)[path[path.length - 1]!] = newValue;
}
