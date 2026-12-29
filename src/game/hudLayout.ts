import type { Tuning } from '../config/tuning';

/** Where things sit in the HUD, in the view's pixels. Free of Phaser, so that the browser tests can use it. */

/** The rows, from the top. The pulse has one only with a back part fitted. */
export const HUD_ROWS = ['PARTS', 'ARMOUR', 'HEAT', 'DASH', 'PULSE'] as const;
export type HudRow = (typeof HUD_ROWS)[number];

export const hudRows = (pulse: boolean): readonly HudRow[] =>
  HUD_ROWS.filter((row) => row !== 'PULSE' || pulse);

/** The middle of a row. The last one stands on the bottom margin. */
export function rowY({ hud, view }: Tuning, rows: readonly HudRow[], row: HudRow): number {
  const below = rows.length - 1 - rows.indexOf(row);
  return view.height - hud.margin - hud.rowGap * (below + 0.5);
}

/** The left end of every bar. */
export const barX = ({ hud }: Tuning): number => hud.margin + hud.labelWidth;

/** The left edge of the mark for slot `i`. */
export const markX = (tuning: Tuning, i: number): number =>
  barX(tuning) + i * (tuning.hud.slotSize + tuning.hud.slotGap);

/** Pip `i` of `pips`: they share the bar's width. */
export function pipSpan(tuning: Tuning, i: number, pips: number): { x: number; width: number } {
  const { barWidth, pipGap } = tuning.hud;
  const width = (barWidth - pipGap * (pips - 1)) / pips;
  return { x: barX(tuning) + i * (width + pipGap), width };
}
