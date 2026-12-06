import Phaser from 'phaser';
import type { Tuning } from '../config/tuning';
import type { Arena } from '../sim/arena';

const toColor = (css: string): number => Phaser.Display.Color.HexStringToColor(css).color;

/** Draws the room in code: the floor, faint floor lines, the walls and the cover. */
export function drawRoom(g: Phaser.GameObjects.Graphics, arena: Arena, look: Tuning['room']): void {
  g.clear();
  g.fillStyle(toColor(look.floorColor));
  g.fillRect(0, 0, arena.width, arena.height);

  if (look.gridSpacing > 0) {
    g.lineStyle(look.gridLineWidth, toColor(look.gridColor));
    for (let x = look.gridSpacing; x < arena.width; x += look.gridSpacing) {
      g.lineBetween(x, 0, x, arena.height);
    }
    for (let y = look.gridSpacing; y < arena.height; y += look.gridSpacing) {
      g.lineBetween(0, y, arena.width, y);
    }
  }

  g.fillStyle(toColor(look.wallColor));
  for (const wall of arena.walls) g.fillRect(wall.x, wall.y, wall.w, wall.h);

  g.fillStyle(toColor(look.coverColor));
  g.lineStyle(look.coverEdgeWidth, toColor(look.coverEdgeColor));
  for (const block of arena.cover) {
    g.fillRect(block.x, block.y, block.w, block.h);
    // The Canvas renderer ignores a line width of 0 and keeps the last one,
    // so a width of 0 has to mean no outline at all.
    if (look.coverEdgeWidth > 0) g.strokeRect(block.x, block.y, block.w, block.h);
  }
}
