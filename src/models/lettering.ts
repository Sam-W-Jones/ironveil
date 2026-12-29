import { CanvasTexture, SRGBColorSpace } from 'three';

const WIDTH = 512;
const HEIGHT = 256;
/** The font's size and the height of the middle of each line, for one line and for two. */
const ONE_LINE = [{ size: 250, y: 140 }];
const TWO_LINES = [
  { size: 118, y: 74 },
  { size: 92, y: 186 },
];

/** Every set of words drawn so far. They are kept for good: there are few, and every skin shares them. */
const drawn = new Map<string, CanvasTexture>();

/**
 * Words as stencilled paint, with `|` between two lines. They are drawn once
 * and shared. The font has to be loaded before the first call: a canvas
 * falls back to another without saying so.
 */
export function letteringTexture(text: string): CanvasTexture {
  let texture = drawn.get(text);
  if (!texture) {
    texture = new CanvasTexture(paint(text));
    texture.anisotropy = 8;
    texture.colorSpace = SRGBColorSpace;
    drawn.set(text, texture);
  }
  return texture;
}

function paint(text: string): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Lettering needs a 2D canvas.');
  context.fillStyle = '#fff';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  const lines = text.split('|');
  const layout = lines.length > 1 ? TWO_LINES : ONE_LINE;
  layout.forEach(({ size, y }, i) => {
    let font = size;
    const setFont = (): void => {
      context.font = `600 ${font}px "Barlow Condensed", "Arial Narrow", sans-serif`;
    };
    setFont();
    while (context.measureText(lines[i]).width > WIDTH - 12 && font > 4) {
      font -= 4;
      setFont();
    }
    context.fillText(lines[i], WIDTH / 2, y);
  });
  wear(context);
  return canvas;
}

/** Thins the paint in a fixed pattern of scratches, so that it looks worn rather than printed. */
function wear(context: CanvasRenderingContext2D): void {
  const image = context.getImageData(0, 0, WIDTH, HEIGHT);
  const { data } = image;
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      const i = (y * WIDTH + x) * 4 + 3;
      const scratch =
        Math.sin(x * 0.31 + Math.sin(y * 0.17) * 3) * Math.sin(y * 0.23 + x * 0.07) > 0.93;
      if (data[i] && scratch) data[i] *= 0.25;
    }
  }
  context.putImageData(image, 0, 0);
}
