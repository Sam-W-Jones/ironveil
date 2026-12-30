import Phaser from 'phaser';
import { fadeOf } from '../sim/bulletStore';
import type { BulletStore } from '../sim/bullets';

/**
 * The bullet's radius in the baked texture, in texture pixels. Each image is
 * scaled from it to its bullet's radius.
 */
const BAKED_RADIUS = 8;

export interface BulletLook {
  readonly color: string;
  /** How far the glow reaches, as a multiple of the bullet's radius. */
  readonly glowSize: number;
  readonly glowAlpha: number;
  /** The dark middle of a phantom: its colour, and the share of the bullet's radius it takes. */
  readonly hole?: { readonly color: string; readonly share: number };
}

/** How strongly bullet i shows, from 0 to 1. One at 0 is not drawn. */
export type Strength = (bullets: BulletStore, i: number) => number;

const whole: Strength = () => 1;

/**
 * Draws one side's bullets as a pool of images that share one canvas
 * texture, baked with a soft glow, so no Phaser lights or filters are needed
 * (handover). The pool grows when more bullets are alive than ever before,
 * and spare images are hidden, never destroyed.
 */
export class BulletView {
  private readonly scene: Phaser.Scene;
  private readonly key: string;
  private readonly texture: Phaser.Textures.CanvasTexture;
  /** Holds the images, so they sit at one depth without the scene sorting thousands. */
  private readonly layer: Phaser.GameObjects.Layer;
  private readonly images: Phaser.GameObjects.Image[] = [];
  /** How many images the last frame showed. */
  private shown = 0;

  constructor(
    scene: Phaser.Scene,
    key: string,
    depth: number,
    private readonly strength: Strength = whole,
  ) {
    const texture = scene.textures.createCanvas(key, 1, 1);
    if (!texture) throw new Error(`could not make the ${key} texture`);
    this.scene = scene;
    this.key = key;
    this.texture = texture;
    this.layer = scene.add.layer().setDepth(depth);
  }

  /** Bakes the bullet: a solid round core, dark in the middle for a phantom, then a glow that fades out. */
  bake(look: BulletLook): void {
    const glowRadius = BAKED_RADIUS * look.glowSize;
    const size = 2 * Math.ceil(glowRadius);
    const resized = size !== this.texture.width;
    this.texture.setSize(size, size);
    const context = this.texture.context;
    context.clearRect(0, 0, size, size);

    const centre = size / 2;
    const gradient = context.createRadialGradient(centre, centre, 0, centre, centre, glowRadius);
    // Offsets are shares of the glow's radius; the core's edge is softened
    // over one texture pixel so it does not shimmer as the bullet moves.
    const core = BAKED_RADIUS / glowRadius;
    const soft = 0.5 / glowRadius;
    const rgba = rgbaOf(look.color);
    if (look.hole) {
      const edge = core * look.hole.share;
      const dark = rgbaOf(look.hole.color)(1);
      gradient.addColorStop(0, dark);
      gradient.addColorStop(Math.max(0, edge - soft), dark);
      gradient.addColorStop(edge + soft, rgba(1));
    } else gradient.addColorStop(0, rgba(1));
    gradient.addColorStop(Math.max(0, core - soft), rgba(1));
    if (core + soft < 1) gradient.addColorStop(core + soft, rgba(look.glowAlpha));
    gradient.addColorStop(1, rgba(0));
    context.fillStyle = gradient;
    context.fillRect(0, 0, size, size);
    this.texture.refresh();

    // A new size changes the texture's frame, which each image measured when
    // it was made; setting the texture again measures it afresh.
    if (resized) for (const image of this.images) image.setTexture(this.key);
  }

  /**
   * Places an image on each live bullet that shows, `alpha` of the way through the last
   * step. A bullet with a range or a life fades out over the last `fadePx` or `fadeSteps` of it.
   */
  draw(bullets: BulletStore, alpha: number, fadePx: number, fadeSteps: number): void {
    const { count, x, y, prevX, prevY, radius } = bullets;
    let used = 0;
    for (let i = 0; i < count; i++) {
      const strength = this.strength(bullets, i);
      if (strength <= 0) continue;
      if (used === this.images.length) this.images.push(this.makeImage());
      this.images[used]
        .setPosition(prevX[i] + (x[i] - prevX[i]) * alpha, prevY[i] + (y[i] - prevY[i]) * alpha)
        .setScale(radius[i] / BAKED_RADIUS)
        .setAlpha(strength * fadeOf(bullets, i, fadePx, fadeSteps))
        .setVisible(true);
      used += 1;
    }
    for (let i = used; i < this.shown; i++) this.images[i].setVisible(false);
    this.shown = used;
  }

  private makeImage(): Phaser.GameObjects.Image {
    const image = new Phaser.GameObjects.Image(this.scene, 0, 0, this.key);
    this.layer.add(image);
    return image;
  }
}

/** A '#rrggbb' colour as an rgba() string maker, for canvas gradients. */
function rgbaOf(css: string): (alpha: number) => string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(css.slice(i, i + 2), 16));
  return (alpha) => `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
