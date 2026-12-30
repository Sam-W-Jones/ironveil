/** The one piece of Node's own that the fight measure uses: the project has no Node types. */
declare module 'node:fs' {
  export function writeFileSync(path: string, data: string): void;
}
