import type { ZodType } from 'zod';
import type { Content } from '../data/content';
import {
  EnemyDefSchema,
  LootDefSchema,
  PartDefSchema,
  PatternDefSchema,
  RoomDefSchema,
  TraitDefSchema,
} from '../data/schemas';
import { el, row } from './dom';
import { getPath, numericPaths, setPath, type Path } from './paths';

interface Def {
  readonly id: string;
}

/**
 * One collapsible section per content file, with a number box for every
 * number in it. An edit is checked against the file's schema first; a value
 * the schema rejects turns the box red and is not applied.
 */
export function contentControls(
  content: Content,
  original: Content,
  onChange: () => void,
): HTMLElement[] {
  const files: [string, readonly Def[], readonly Def[], ZodType][] = [
    [
      'patterns.json',
      [...content.patterns.values()],
      [...original.patterns.values()],
      PatternDefSchema,
    ],
    ['enemies.json', [...content.enemies.values()], [...original.enemies.values()], EnemyDefSchema],
    ['elites.json', [...content.elites.values()], [...original.elites.values()], TraitDefSchema],
    ['room.json', [content.room], [original.room], RoomDefSchema],
    ['parts.json', [...content.parts.values()], [...original.parts.values()], PartDefSchema],
    ['loot.json', [...content.loot.values()], [...original.loot.values()], LootDefSchema],
  ];
  return files.map(([file, defs, originals, schema]) =>
    el(
      'details',
      {},
      el('summary', { textContent: file }),
      ...defs.flatMap((def) => [
        el('div', { className: 'def', textContent: def.id }),
        ...numberBoxes(
          def,
          originals.find((o) => o.id === def.id),
          schema,
          onChange,
        ),
      ]),
    ),
  );
}

interface NumberBox {
  readonly line: HTMLElement;
  /** Checks the value shown in the box and applies it if the schema accepts it. */
  readonly check: () => void;
}

/** A number box for every number in one def. */
function numberBoxes(
  def: Def,
  before: Def | undefined,
  schema: ZodType,
  onChange: () => void,
): HTMLElement[] {
  const boxes: NumberBox[] = [];
  // Some rules compare two numbers, such as cover against the room's width,
  // so an edit that applies may make a refused value in another box fine.
  const recheckRefused = (): void => {
    for (const box of boxes) if (box.line.classList.contains('invalid')) box.check();
  };
  for (const path of numericPaths(def)) {
    boxes.push(
      numberBox(def, before, path, schema, () => {
        onChange();
        recheckRefused();
      }),
    );
  }
  return boxes.map((box) => box.line);
}

function numberBox(
  def: Def,
  before: Def | undefined,
  path: Path,
  schema: ZodType,
  onApplied: () => void,
): NumberBox {
  const name = path.join('.');
  const input = el('input', { type: 'number', step: 'any', value: String(getPath(def, path)) });
  input.setAttribute('aria-label', `${def.id}.${name}`);
  const line = row(name, `${def.id}.${name}`, input);
  const markChanged = () =>
    line.classList.toggle('changed', getPath(def, path) !== getPath(before, path));

  const check = (): void => {
    const value = input.valueAsNumber;
    const candidate = structuredClone(def);
    setPath(candidate, path, value);
    const result = Number.isFinite(value) ? schema.safeParse(candidate) : undefined;
    if (!result?.success) {
      line.classList.add('invalid');
      input.title = result?.error.issues[0]?.message ?? 'not a number';
      return;
    }
    line.classList.remove('invalid');
    input.title = '';
    setPath(def, path, value);
    markChanged();
    onApplied();
  };
  input.addEventListener('input', check);
  markChanged();
  return { line, check };
}
