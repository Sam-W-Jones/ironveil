import Phaser from 'phaser';

/** A '#rrggbb' colour from tuning.ts as the number Phaser's drawing calls take. */
export const toColor = (css: string): number => Phaser.Display.Color.HexStringToColor(css).color;
