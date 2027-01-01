import type Phaser from 'phaser';
import { tuning } from '../config/tuning';
import type { Side } from '../sim/map';
import type { World } from '../sim/world';
import type { StageView } from '../stage/space';
import { toColor } from './color';
import {
  doorSigns,
  mechBox,
  placeSigns,
  signsShown,
  type DoorSign,
  type PlacedSign,
} from './doorSigns';
import type { Box } from './hudLayout';
import { TextPool, wordSize, type TextLook } from './hudText';
import { signSize } from './runMap';
import { drawSign } from './signDraw';
import { signColour } from './signs';

/** How far a sign's plate is from where it belongs, eased so that it never jumps. */
interface Offset {
  x: number;
  y: number;
}

/** A sign's two lines, and the room they take. */
interface Words {
  readonly head: Phaser.GameObjects.Text;
  readonly body: Phaser.GameObjects.Text;
  readonly width: number;
  readonly height: number;
}

/**
 * Draws the signs at the doors: a plate like the room's own on the map, with
 * its sign, an arrow toward a door outside the view, and beside the door you
 * stand by, the sign in words. See doorSigns.ts.
 */
export class DoorSignView {
  private readonly texts: TextPool;
  private readonly offsets = new Map<Side, Offset>();
  /** The room the offsets are for. */
  private room = '';

  constructor(scene: Phaser.Scene, font: string) {
    this.texts = new TextPool(scene, font);
  }

  sharpen(pixels: number): void {
    this.texts.sharpen(pixels);
  }

  /** Draws them clear of the `obstacles` and of your mech, and returns the room they take. */
  draw(
    g: Phaser.GameObjects.Graphics,
    world: World,
    view: StageView,
    obstacles: readonly Box[],
    frameMs: number,
  ): readonly Box[] {
    const shown = signsShown(world, tuning.runHud);
    if (shown <= 0) {
      this.texts.hideFrom(0);
      return [];
    }
    const signs = doorSigns(world, view, tuning);
    const words = signs.map((sign, i) => this.write(i, sign, shown));
    this.texts.hideFrom(signs.length * 2);
    const inTheWay = [...obstacles, mechBox(world, view, tuning)];
    const placed = placeSigns(signs, words, inTheWay, tuning);
    const room = `${world.run?.seed} ${world.run?.sector} ${world.run?.roomId}`;
    if (room !== this.room) this.offsets.clear();
    this.room = room;
    signs.forEach((sign, i) => this.drawOne(g, sign, placed[i]!, words[i]!, shown, frameMs));
    return placed.map(({ box }) => box);
  }

  /** Sets a sign's words, which are placed once it is known how much room they take. */
  private write(i: number, { word, line, near }: DoorSign, shown: number): Words {
    const { hud, runHud: look } = tuning;
    const alpha = near * shown;
    const common = { ox: 0, oy: 0, alpha, outline: true } satisfies Partial<TextLook>;
    const head = this.texts.put(i * 2, word, 0, 0, {
      ...common,
      size: wordSize(look.promptSize),
      colour: look.hereColor,
      spacing: 1,
    });
    const body = this.texts.put(i * 2 + 1, line, 0, 0, {
      ...common,
      size: wordSize(hud.labelSize),
      colour: hud.textColor,
    });
    return {
      head,
      body,
      width: Math.max(head.width, body.width),
      height: head.height + body.height,
    };
  }

  private drawOne(
    g: Phaser.GameObjects.Graphics,
    sign: DoorSign,
    placed: PlacedSign,
    words: Words,
    shown: number,
    frameMs: number,
  ): void {
    const { runHud: look, view } = tuning;
    const { side, width, height, toward, near } = sign;
    const { words: way } = placed;
    const wanted = { x: placed.x - sign.x, y: placed.y - sign.y };
    const offset = this.offsets.get(side) ?? wanted;
    const share = 1 - Math.exp(-frameMs / Math.max(1, look.signMoveMs));
    offset.x += (wanted.x - offset.x) * share;
    offset.y += (wanted.y - offset.y) * share;
    this.offsets.set(side, offset);
    const x = sign.x + offset.x;
    const y = sign.y + offset.y;
    const [left, top] = [x - width / 2, y - height / 2];
    const been = sign.sign === 'been';
    g.fillStyle(toColor(been ? look.beenColor : view.background), look.signPlate * shown);
    g.fillRect(left, top, width, height);
    if (near > 0) {
      // Under the words too, since they may lie over a pale wall.
      const long = words.width + look.signGap * 2;
      const tall = Math.max(height, words.height);
      g.fillStyle(toColor(view.background), look.signPlate * 0.8 * near * shown);
      g.fillRect(way > 0 ? left + width : left - long, y - tall / 2, long, tall);
    }
    g.lineStyle(1, toColor(been ? look.beenColor : look.signEdgeColor), shown);
    g.strokeRect(left + 0.5, top + 0.5, width - 1, height - 1);
    const size = (signSize(tuning) * height) / look.roomHeight;
    drawSign(g, sign.sign, x, y, size, signColour(sign.sign, tuning), shown);
    if (toward !== null) {
      // Clear of the plate's corner, whichever way it points.
      const reach =
        Math.min(
          width / 2 / Math.max(1e-6, Math.abs(Math.cos(toward))),
          height / 2 / Math.max(1e-6, Math.abs(Math.sin(toward))),
        ) + look.signArrow;
      drawArrow(g, x + Math.cos(toward) * reach, y + Math.sin(toward) * reach, toward, shown);
    }
    // The words start, or end, at the plate, and the two lines stand level with its middle.
    const from = x + way * (width / 2 + look.signGap);
    const { head, body } = words;
    const above = y - words.height / 2;
    head.setPosition(way > 0 ? from : from - head.width, above);
    body.setPosition(way > 0 ? from : from - body.width, above + head.height);
  }
}

/** A small arrow head at (x, y). */
function drawArrow(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  angle: number,
  alpha: number,
): void {
  const { signArrow: size, prizeColor } = tuning.runHud;
  const cos = Math.cos(angle) * size * 0.5;
  const sin = Math.sin(angle) * size * 0.5;
  g.fillStyle(toColor(prizeColor), alpha);
  g.fillTriangle(x + cos, y + sin, x - cos - sin, y - sin + cos, x - cos + sin, y - sin - cos);
}
