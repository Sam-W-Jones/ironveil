import type Phaser from 'phaser';
import { tuning } from '../config/tuning';
import type { InputNames } from '../input/names';
import { healthOf, phaseShareOf } from '../sim/enemies';
import { actionFor, worthRefit, type Action } from '../sim/interact';
import { bossOf, currentSector, waveOf, type Run } from '../sim/runState';
import type { World } from '../sim/world';
import { toColor } from './color';
import { bossBarY, footBox, footX, mapBox, stackUp, topSpan, type Box } from './hudLayout';
import { bossCard, fade, footLine, SectorNote, type BossCard } from './hudNotes';
import { shade } from './hudShade';
import { show, type TextLook } from './hudText';
import { PaidNote, type PaidLine } from './paidNote';
import { ScrapNote } from './scrapNote';
import { mapPicture, signSize, type MapCell } from './runMap';
import { drawSign } from './signDraw';
import { signColour } from './signs';

const PROMPTS: Readonly<Record<Action, string>> = {
  repair: 'REPAIR',
  ride: 'RIDE THE LIFT',
  refit: 'REFIT',
};

/** The prompt at a bench that mends parts but not armour (threat level 6). */
const PARTS_ONLY = 'REPAIR PARTS';

/** What the HUD tells you besides the world: what your keys or buttons are called, and a hint, or ''. */
export interface HudWords {
  readonly names: InputNames;
  readonly hint: string;
  /** Whether a cutscene has shown the name of the boss that is waking. */
  readonly named: boolean;
  /** Whether a menu, the launch or a cutscene holds the world. */
  readonly held: boolean;
}

/** The words the run's HUD writes. Each is one text object, drawn again only when it changes. */
const WORDS = [
  'sector',
  'wave',
  'scrap',
  'boss',
  'prompt',
  'note',
  'hint',
  'bannerSmall',
  'bannerLarge',
] as const;
type Word = (typeof WORDS)[number];

/**
 * The run's part of the HUD: a map of the sector in the top right corner,
 * the boss's health along the top with its card while it warms up, what E
 * would do at the foot with a line over it and a hint for someone new, and
 * the sector's name as you enter it. In the sandbox it shows only what is at
 * the foot. The card and the sector's name are never up together.
 */
export class RunHud {
  private readonly texts: Readonly<Record<Word, Phaser.GameObjects.Text>>;
  private readonly sector = new SectorNote();
  private readonly paid = new PaidNote();
  private readonly scrap = new ScrapNote();
  /** The space the lines at the foot took as last drawn: none, at the view's foot, when there are none. */
  foot: Box = { left: 0, top: tuning.view.height, right: 0, bottom: tuning.view.height };
  /** The space the map took as last drawn, or null in the sandbox. */
  map: Box | null = null;

  constructor(scene: Phaser.Scene, fontFamily: string) {
    const make = (): Phaser.GameObjects.Text => scene.add.text(0, 0, '', { fontFamily });
    const texts = {} as Record<Word, Phaser.GameObjects.Text>;
    for (const word of WORDS) texts[word] = make();
    this.texts = texts;
  }

  /** Draws it all. `redraw` is true when the texts must be drawn again at `pixels` to stay sharp. */
  draw(
    g: Phaser.GameObjects.Graphics,
    world: World,
    { names, hint, named, held }: HudWords,
    frameMs: number,
    pixels: number,
    redraw: boolean,
  ): void {
    if (redraw) for (const word of WORDS) this.texts[word].setResolution(pixels).updateText();
    const { hud, runHud: look, view } = tuning;
    const { run } = world;
    const does = world.refit ? null : actionFor(world);
    const action = does === 'refit' && !worthRefit(world) ? null : does;
    // Where the bench mends parts but not armour, the prompt says so.
    const prompt =
      action === 'repair' && !world.threat.benchMendsPips ? PARTS_ONLY : PROMPTS[action ?? 'refit'];
    const words = action ? `${names.interact.toUpperCase()}   ${prompt}` : '';
    // What stands to be taken, or left behind, matters more than what was just paid.
    const line = footLine(world);
    const paid = this.paid.update(world, frameMs, look);
    const note = line ? { text: line, alpha: 1 } : world.refit ? null : paid;
    this.drawFoot(words, note, world.refit ? '' : hint);
    this.map = null;
    if (!run) return;

    const sector = currentSector(world, run);
    const label = hud.labelSize;
    const right = view.width - hud.margin;
    const labelAt: TextLook = { size: label, colour: hud.textColor, ox: 1, oy: 0, spacing: 1 };
    this.write('sector', sector.name.toUpperCase(), right, hud.margin, labelAt);
    const picture = mapPicture(run, tuning, hud.margin + label + hud.shadePad);
    const box = mapBox(tuning, picture, this.texts.sector.width);
    this.map = box;
    shade(g, box, tuning);
    g.lineStyle(1, toColor(look.unknownColor));
    for (const { x0, y0, x1, y1 } of picture.links) g.lineBetween(x0, y0, x1, y1);
    for (const cell of picture.cells) this.drawRoom(g, cell);
    g.lineStyle(2, toColor(look.hereColor));
    for (const { x0, y0, x1, y1 } of picture.bars) g.lineBetween(x0, y0, x1, y1);

    const wave = waveOf(run);
    const several = wave && wave.of > 1 ? `WAVE ${wave.wave} / ${wave.of}` : '';
    const under = picture.bottom + hud.shadePad / 2;
    this.write('wave', several, right, under, { ...labelAt, spacing: 0 });
    const scrap = this.scrap.update(world, frameMs, tuning);
    const below = under + (several ? label + look.lineGap : 0);
    const { alpha } = scrap ?? {};
    this.write('scrap', scrap?.text ?? '', right, below, { ...labelAt, spacing: 0, alpha });
    // Everything along the top keeps to the room left of the map.
    const card = bossCard(world);
    this.drawBoss(g, world, card, named, box.left);
    const age = this.sector.update(run, held, frameMs);
    this.drawBanner(run, sector.name, age, card, named, box.left);
  }

  /** The prompt, the line over it and the hint over that, stacked up from the foot and kept clear of the rows. */
  private drawFoot(prompt: string, note: PaidLine | null, hint: string): void {
    const { hud, runHud: look, view } = tuning;
    const wrap = footBox(tuning);
    const size = look.promptSize;
    const colour = look.hereColor;
    const lines: [Word, string, TextLook][] = [
      ['prompt', prompt, { size, colour, ox: 0.5, oy: 1, outline: true }],
      [
        'note',
        note?.text ?? '',
        { size, colour, ox: 0.5, oy: 1, outline: true, alpha: note?.alpha },
      ],
      ['hint', hint, { size, colour, ox: 0.5, oy: 1, outline: true }],
    ];
    const width = wrap.right - wrap.left;
    const shown = lines.filter(([, words]) => words !== '');
    for (const [word, words, text] of lines)
      this.write(word, words, 0, 0, { ...text, wrap: width });
    const heights = shown.map(([word]) => this.texts[word].height);
    const widest = Math.max(0, ...shown.map(([word]) => this.texts[word].width));
    const feet = stackUp(view.height - hud.margin, heights, look.lineGap);
    const x = footX(tuning, widest);
    shown.forEach(([word], i) => this.texts[word].setPosition(x, feet[i]));
    const last = shown.length - 1;
    const top = last < 0 ? view.height : feet[last]! - heights[last]!;
    this.foot = { left: x - widest / 2, right: x + widest / 2, top, bottom: view.height };
  }

  private drawRoom(g: Phaser.GameObjects.Graphics, cell: MapCell): void {
    const { runHud: look, view } = tuning;
    const { x, y, width, height, state, mark } = cell;
    if (state === 'unknown') {
      g.lineStyle(1, toColor(look.unknownColor));
      g.strokeRect(x + 0.5, y + 0.5, width - 1, height - 1);
    } else {
      g.fillStyle(toColor(state === 'here' ? look.hereColor : look.beenColor));
      g.fillRect(x, y, width, height);
    }
    if (!mark) return;
    // The room you are in is pale, so its sign is dark.
    const colour = state === 'here' ? view.background : signColour(mark, tuning);
    drawSign(g, mark, x + width / 2, y + height / 2, signSize(tuning), colour);
  }

  /**
   * The boss's health along the top, with its name over it. While it warms up
   * the bar fills as it wakes and the card names it instead, unless it has
   * been `named` already.
   */
  private drawBoss(
    g: Phaser.GameObjects.Graphics,
    world: World,
    card: BossCard | null,
    named: boolean,
    mapLeft: number,
  ): void {
    const { hud, runHud: look } = tuning;
    const boss = bossOf(world);
    const bar = topSpan(tuning, mapLeft, look.bossWidth);
    const top = hud.margin;
    const name = boss && (!card || named) ? boss.def.name.toUpperCase() : '';
    const middle = bar.x + bar.width / 2;
    this.write('boss', name, middle, top, {
      size: look.promptSize,
      colour: look.hereColor,
      ox: 0.5,
      oy: 0,
      outline: true,
    });
    if (!boss) return;
    const share = card ? card.share : Math.max(0, 1 - boss.harm / healthOf(boss));
    const y = bossBarY(tuning);
    g.fillStyle(toColor(hud.trackColor));
    g.fillRect(bar.x, y, bar.width, look.bossHeight);
    g.fillStyle(toColor(look.bossColor));
    g.fillRect(bar.x, y, bar.width * share, look.bossHeight);
    // A notch at each point where it changes how it fights.
    g.fillStyle(toColor(look.hereColor));
    for (let i = 0; i < boss.def.phases.length; i++) {
      g.fillRect(bar.x + bar.width * phaseShareOf(boss, i) - 0.75, y - 3, 1.5, look.bossHeight + 6);
    }
  }

  /**
   * The sector's number and name as you enter it, or a waking boss's name
   * large: the same lettering, in the same place. They fade in and out, and
   * the card takes the place of the sector's, which has been up for `age` ms.
   */
  private drawBanner(
    run: Run,
    name: string,
    age: number,
    card: BossCard | null,
    named: boolean,
    mapLeft: number,
  ): void {
    const { runHud: look, view } = tuning;
    const left = look.bannerMs - age;
    const sectors = left > 0 && !run.ended && !card;
    const alpha = card
      ? fade(card.age, card.left, look.fadeInMs, look.fadeOutMs)
      : fade(age, left, look.fadeInMs, look.fadeOutMs);
    const small = card ? 'BOSS' : sectors ? `SECTOR ${run.sector + 1}` : '';
    const large = card ? card.name : sectors ? name.toUpperCase() : '';
    const y = view.height * 0.24;
    const shown = small === '' || (card && named) ? 0 : alpha;
    const small_: TextLook = {
      size: look.promptSize,
      colour: tuning.hud.textColor,
      ox: 0.5,
      oy: 1,
      alpha: shown,
      outline: true,
      spacing: 3,
    };
    const large_: TextLook = {
      size: look.bannerSize,
      colour: look.hereColor,
      ox: 0.5,
      oy: 0,
      alpha: shown,
      outline: true,
      spacing: 5,
    };
    this.write('bannerSmall', small, 0, y - 4, small_);
    this.write('bannerLarge', large, 0, y, large_);
    // Both stand over the same middle, as near the view's as the map allows.
    const widest = Math.max(this.texts.bannerSmall.width, this.texts.bannerLarge.width);
    const span = topSpan(tuning, mapLeft, widest);
    const x = span.x + span.width / 2;
    this.texts.bannerSmall.setX(x);
    this.texts.bannerLarge.setX(x);
  }

  /** Puts words on the screen, touching the text object only where something changed. */
  private write(word: Word, words: string, x: number, y: number, look: TextLook): void {
    show(this.texts[word], words, x, y, look);
  }
}
