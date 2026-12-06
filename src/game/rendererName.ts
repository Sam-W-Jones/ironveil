import Phaser from 'phaser';

const RENDERER_NAMES: Record<number, string> = {
  [Phaser.CANVAS]: 'Canvas',
  [Phaser.WEBGL]: 'WebGL',
};

/**
 * The renderer Phaser chose. Phaser.AUTO falls back to Canvas without any
 * error if WebGL fails, so this is shown rather than assumed.
 */
export function rendererName(game: Phaser.Game): string {
  if (!game.isBooted) return 'starting';
  return RENDERER_NAMES[game.renderer.type] ?? 'unknown';
}
