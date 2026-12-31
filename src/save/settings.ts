import * as z from 'zod';
import { PALETTE_IDS } from '../config/palettes';
import { BindingsSchema, DEFAULT_BINDINGS } from '../input/bindings';
import { QUALITY_LEVELS } from '../stage/quality';

/**
 * What a player may change (plan, Phase 6). Every setting has a fallback, so
 * a record from an older version, or with a wrong value in it, keeps the rest.
 */

/** From none, 0, to all, 1. */
const share = (usual: number) => z.number().min(0).max(1).catch(usual).default(usual);

/** How fast enemy bullets may fly, as a share of the usual. */
export const ASSIST_SPEEDS = [1, 0.85, 0.7] as const;
/** How large the HUD may be. */
export const HUD_SIZES = [1, 1.25, 1.5] as const;
/** How large the words that come and go are made: see src/ui/wordsRule.ts. */
export const TEXT_SIZES = ['normal', 'large'] as const;
export const QUALITY_CHOICES = ['auto', ...QUALITY_LEVELS] as const;

/** Whether the system asks for less movement on the screen. */
const calm = (): boolean =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

const onUnlessCalm = z
  .boolean()
  .catch(() => !calm())
  .default(() => !calm());

export const SettingsSchema = z.object({
  volume: share(1),
  effects: share(1),
  music: share(1),
  /** How much the 3D picture draws. `auto` guesses, and steps down when frames run late. */
  quality: z.enum(QUALITY_CHOICES).catch('auto').default('auto'),
  /** Both start off when the system asks for less movement. */
  shake: onUnlessCalm,
  flashes: onUnlessCalm,
  /** How much of what exposure does to the picture's edge is shown. */
  edge: share(1),
  /** Landings, launches, and the bosses' entrances and ends. */
  cutscenes: z.boolean().catch(true).default(true),
  /** Phantom bullets are drawn faintly, so that none is taken for a real one. */
  plainPhantoms: z.boolean().catch(false).default(false),
  bullets: z.enum(PALETTE_IDS).catch('standard').default('standard'),
  hudSize: z.literal(HUD_SIZES).catch(1).default(1),
  /** The launch's lines, captions, hints and notes: normal, or about a third larger. */
  text: z.enum(TEXT_SIZES).catch('normal').default('normal'),
  /** Enemy bullets fly at this share of their speed. The run's summary says so when it is under 1. */
  assist: z.literal(ASSIST_SPEEDS).catch(1).default(1),
  /** How much of the controller's pull toward enemies there is. */
  aimPull: share(1),
  keys: BindingsSchema.default({ ...DEFAULT_BINDINGS }),
  /** The hints already seen: see hints.ts. */
  hints: z.array(z.string()).catch([]).default([]),
  /** The landings shown lately, the last one last: see landings.ts. */
  landings: z.array(z.string()).catch([]).default([]),
  /** The bosses whose entrance has been shown, by id: it is short from then on. */
  entrances: z.array(z.string()).catch([]).default([]),
});
export type Settings = z.infer<typeof SettingsSchema>;
export type SettingName = keyof Settings;
