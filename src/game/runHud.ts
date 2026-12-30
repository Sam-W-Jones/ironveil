import type Phaser from 'phaser';
import { tuning } from '../config/tuning';
import type { InputNames } from '../input/names';
import { healthOf } from '../sim/enemies';
import { actionFor, type Action } from '../sim/interact';
import { bossOf, currentSector, waveOf, type Run } from '../sim/runState';
import type { World } from '../sim/world';
import { toColor } from './color';
import { mapPicture, type MapCell } from './runMap';

const PROMPTS: Readonly<Record<Action, string>> = {
  repair: 'REPAIR',
  ride: 'RIDE THE LIFT',
  refit: 'REFIT',
};

/** What the HUD tells you besides the world: what your keys or buttons are called, and a hint, or ''. */
export interface HudWords {
  readonly names: InputNames;
  readonly hint: string;
}

/** The words the run's HUD writes. Each is one text object, drawn again only when it changes. */
const WORDS = ['sector', 'wave', 'boss', 'prompt', 'hint', 'bannerSmall', 'bannerLarge'] as const;
type Word = (typeof WORDS)[number];

/**
 * The run's part of the HUD: a map of the sector in the top right corner,
 * the boss's health along the top, what E would do at the foot with a hint
 * for someone new over it, and the sector's name as you enter it. In the
 * sandbox it shows only what is at the foot.
 */
export class RunHud {
  private readonly texts: Readonly<Record<Word, Phaser.GameObjects.Text>>;
  /** The run and sector whose name was last shown, and how long it has been up. */
  private banner = { run: null as Run | null, sector: -1, age: Infinity };

  constructor(scene: Phaser.Scene, fontFamily: string) {
    const make = (): Phaser.GameObjects.Text => scene.add.text(0, 0, '', { fontFamily });
    this.texts = {
      sector: make().setOrigin(1, 0),
      wave: make().setOrigin(1, 0),
      boss: make().setOrigin(0.5, 0),
      prompt: make().setOrigin(0.5, 1),
      hint: make().setOrigin(0.5, 1),
      bannerSmall: make().setOrigin(0.5, 1),
      bannerLarge: make().setOrigin(0.5, 0),
    };
    this.texts.sector.setLetterSpacing(1);
    this.texts.bannerSmall.setLetterSpacing(3);
    this.texts.bannerLarge.setLetterSpacing(5);
  }

  /** Draws it all. `redraw` is true when the texts must be drawn again at `pixels` to stay sharp. */
  draw(
    g: Phaser.GameObjects.Graphics,
    world: World,
    { names, hint }: HudWords,
    frameMs: number,
    pixels: number,
    redraw: boolean,
  ): void {
    if (redraw) for (const word of WORDS) this.texts[word].setResolution(pixels).updateText();
    const { hud, runHud: look, view } = tuning;
    const { run } = world;
    const middle = view.width / 2;
    const action = world.refit ? null : actionFor(world);
    const foot = view.height - hud.margin;
    const size = look.promptSize;
    const words = action ? `${names.interact.toUpperCase()}   ${PROMPTS[action]}` : '';
    this.write('prompt', words, middle, foot, size, look.hereColor);
    // Always at one height, so it does not jump as a prompt comes and goes.
    this.write('hint', world.refit ? '' : hint, middle, foot - size * 2, size, look.hereColor);
    if (!run) return;

    const sector = currentSector(world, run);
    const label = hud.labelSize;
    const right = view.width - hud.margin;
    this.write('sector', sector.name.toUpperCase(), right, hud.margin, label, hud.textColor);
    const picture = mapPicture(run, tuning, hud.margin + label + 8);
    const edge = Math.min(right - this.texts.sector.width, ...picture.cells.map(({ x }) => x)) - 8;
    g.fillStyle(toColor(view.background), look.mapShade);
    g.fillRect(edge, hud.margin - 8, view.width - edge, picture.bottom + label + 16 - hud.margin);
    g.lineStyle(1, toColor(look.unknownColor));
    for (const { x0, y0, x1, y1 } of picture.links) g.lineBetween(x0, y0, x1, y1);
    for (const cell of picture.cells) this.drawRoom(g, cell);

    const wave = waveOf(run);
    const several = wave && wave.of > 1 ? `WAVE ${wave.wave} / ${wave.of}` : '';
    this.write('wave', several, right, picture.bottom + 7, label, hud.textColor);
    this.drawBoss(g, world, middle);
    this.drawBanner(run, sector.name, frameMs);
  }

  private drawRoom(g: Phaser.GameObjects.Graphics, cell: MapCell): void {
    const { runHud: look } = tuning;
    const { x, y, width, height, state, mark } = cell;
    if (state === 'unknown') {
      g.lineStyle(1, toColor(look.unknownColor));
      g.strokeRect(x + 0.5, y + 0.5, width - 1, height - 1);
    } else {
      g.fillStyle(toColor(state === 'here' ? look.hereColor : look.beenColor));
      g.fillRect(x, y, width, height);
    }
    if (!mark) return;
    const cx = x + width / 2;
    const cy = y + height / 2;
    const reach = Math.min(width, height) / 2 - 1.5;
    // Each has a shape of its own, so the colours need not be told apart.
    g.fillStyle(toColor(mark === 'bay' ? look.bayColor : look.dangerColor));
    if (mark === 'bay') {
      g.fillRect(cx - reach, cy - 0.75, reach * 2, 1.5);
      g.fillRect(cx - 0.75, cy - reach, 1.5, reach * 2);
    } else if (mark === 'boss') {
      g.fillRect(cx - reach * 1.5, cy - reach, reach * 3, reach * 2);
    } else {
      g.fillTriangle(cx, cy - reach, cx + reach * 1.3, cy + reach, cx - reach * 1.3, cy + reach);
    }
  }

  private drawBoss(g: Phaser.GameObjects.Graphics, world: World, middle: number): void {
    const { hud, runHud: look } = tuning;
    const boss = bossOf(world);
    const top = hud.margin;
    const name = boss ? boss.def.name.toUpperCase() : '';
    this.write('boss', name, middle, top, look.promptSize, look.hereColor);
    if (!boss) return;
    const share = Math.max(0, 1 - boss.harm / healthOf(boss));
    const y = top + look.promptSize + 7;
    const x = middle - look.bossWidth / 2;
    g.fillStyle(toColor(hud.trackColor));
    g.fillRect(x, y, look.bossWidth, look.bossHeight);
    g.fillStyle(toColor(look.bossColor));
    g.fillRect(x, y, look.bossWidth * share, look.bossHeight);
    // A notch at each point where it changes how it fights.
    g.fillStyle(toColor(look.hereColor));
    for (const { belowHealth } of boss.def.phases) {
      g.fillRect(x + look.bossWidth * belowHealth - 0.75, y - 3, 1.5, look.bossHeight + 6);
    }
  }

  /** The sector's number and name, as you enter it. It fades in and out, and waits out the dark. */
  private drawBanner(run: Run, name: string, frameMs: number): void {
    const { hud, runHud: look, view } = tuning;
    const { banner } = this;
    if (banner.run !== run || banner.sector !== run.sector) {
      this.banner = { run, sector: run.sector, age: 0 };
    } else if (!run.transition) {
      banner.age += frameMs;
    }
    const left = look.bannerMs - this.banner.age;
    const show = left > 0 && !run.ended;
    const alpha = Math.min(1, this.banner.age / 300, left / 700);
    const x = view.width / 2;
    const y = view.height * 0.24;
    const small = show ? `SECTOR ${run.sector + 1}` : '';
    const large = show ? name.toUpperCase() : '';
    this.write('bannerSmall', small, x, y - 4, look.promptSize, hud.textColor);
    this.write('bannerLarge', large, x, y, look.bannerSize, look.hereColor);
    if (!show) return;
    this.texts.bannerSmall.setAlpha(alpha);
    this.texts.bannerLarge.setAlpha(alpha);
  }

  /** Puts words on the screen, touching the text object only where something changed. */
  private write(
    word: Word,
    words: string,
    x: number,
    y: number,
    size: number,
    colour: string,
  ): void {
    const text = this.texts[word];
    text.setVisible(words !== '');
    if (words === '') return;
    if (text.text !== words) text.setText(words);
    if (text.style.fontSize !== `${size}px`) text.setFontSize(size);
    if (text.style.color !== colour) text.setColor(colour);
    text.setPosition(x, y);
  }
}
