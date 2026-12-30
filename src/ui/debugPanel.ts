import './debugPanel.css';
import { defaultTuning, tuningSpec, type Tuning } from '../config/tuning';
import { loadBuiltInContent, type Content } from '../data/content';
import type { FrameSummary } from '../game/frameStats';
import type { PictureReport } from '../game/pictures';
import { powerLeft } from '../sim/budget';
import type { MechStats, SlotName } from '../sim/build';
import { visitPicker, type VisitKind } from './visitPicker';
import { buildControls, type BuildControls, type BuildHost } from './buildControls';
import { describeChanges, resetContent, resetTuning } from './changes';
import { contentControls } from './contentControls';
import { el } from './dom';
import { guardPanelInput, isNumberBox } from './panelInput';
import { tuningControls, type LiveValues, type TuningControls } from './tuningControls';

export interface PanelStatus {
  readonly fps: number;
  readonly renderer: string;
  /** What the 3D picture is doing, or null before it starts. */
  readonly picture: PictureReport | null;
  readonly frames: FrameSummary;
  /** Live bullets: enemy and yours. */
  readonly bullets: { readonly enemy: number; readonly player: number };
  /** Stress mode's bullet count, or 0 when it is off. */
  readonly stress: number;
  /** Enemies alive or warming up. */
  readonly enemies: number;
  /** One line on the sound: waiting, on, muted or paused. */
  readonly sound: string;
  /** The mech's numbers, for its budgets, or null before the game has started. */
  readonly mech: MechStats | null;
  /** The slots whose parts are offline. */
  readonly offline: readonly SlotName[];
}

/** What the panel needs from the game. */
export interface DebugPanelHost extends BuildHost {
  /** The seed of the world now. */
  seed(): number;
  /** The live tuning values, which the panel edits in place. */
  readonly tuning: Tuning;
  /** The live content, which the panel edits in place. */
  readonly content: Content;
  status(): PanelStatus;
  /** The invulnerability toggle: whether enemy bullets pass through the player. */
  invulnerable(): boolean;
  setInvulnerable(on: boolean): void;
  /** The mute switch. */
  muted(): boolean;
  setMuted(on: boolean): void;
  /** Adds an enemy at once, above the room's count. */
  spawnEnemy(): void;
  /** Drops a random part at the mech's feet in the next step. */
  dropPart(): void;
  /** Adds scrap to the run, enough for one upgrade. Outside a run it does nothing. */
  giveScrap(): void;
  /** Puts the mech in a room of a kind, the `nth` from 0, in a sector counted from 0. */
  visit(sector: number, kind: VisitKind, nth: number): void;
  /** Called after every value has gone back to its default, for what the settings screen has set. */
  onReset(): void;
  /** The defaults with the settings screen's choices worked in: what the game has when nothing is changed here. */
  settled(): Tuning;
  /** Called after any value changes, so the game can redraw what depends on it. */
  onChange(): void;
  /** Called after the panel opens or closes, so the game can refit its canvas. */
  onLayout(): void;
}

/** The key left of 1, wherever it sits on the keyboard's layout. */
const TOGGLE_KEY = 'Backquote';

/**
 * The debug panel (architecture rule 6): status lines, a control for every
 * tuning value and content number, and buttons to copy or undo changes. It
 * sits in a column to the right of the game and opens with the ` key.
 */
export function createDebugPanel(host: DebugPanelHost, startOpen: boolean): void {
  const defaults = defaultTuning();
  const original = loadBuiltInContent();

  const status = el('pre', {
    className: 'status',
    title:
      'work: time the game spends updating and drawing each frame\n' +
      'gap: time from one frame to the next (16.7 ms is 60 fps)',
  });
  const copy = el('button', { type: 'button', textContent: 'Copy changes' });
  const reset = el('button', { type: 'button', textContent: 'Reset all' });
  const spawn = el('button', {
    type: 'button',
    textContent: 'Spawn enemy',
    title: 'Adds one now, away from you. It is not replaced when it dies.',
  });
  spawn.addEventListener('click', () => host.spawnEnemy());
  const drop = el('button', {
    type: 'button',
    textContent: 'Drop part',
    title: 'Drops a random part at your feet. Stand on it and press E to refit.',
  });
  drop.addEventListener('click', () => host.dropPart());
  const scrap = el('button', {
    type: 'button',
    textContent: 'Give scrap',
    title: 'Enough for one upgrade. Press E in a quiet room to spend it.',
  });
  scrap.addEventListener('click', () => host.giveScrap());
  const goTo = visitPicker(host.content.sectors, (sector, kind, nth) =>
    host.visit(sector, kind, nth),
  );
  const output = el('textarea', { readOnly: true, hidden: true, rows: 10 });
  const invulnerable = el('input', { type: 'checkbox', checked: host.invulnerable() });
  invulnerable.setAttribute('aria-label', 'invulnerable');
  invulnerable.addEventListener('change', () => host.setInvulnerable(invulnerable.checked));
  const muted = el('input', { type: 'checkbox', checked: host.muted() });
  muted.setAttribute('aria-label', 'muted');
  muted.addEventListener('change', () => host.setMuted(muted.checked));
  output.setAttribute('aria-label', 'Changes');
  const controls = el('div');
  const panel = el(
    'aside',
    { id: 'debug-panel', hidden: true },
    status,
    el('div', { className: 'actions' }, copy, reset, spawn, drop, scrap, goTo),
    output,
    el(
      'label',
      {
        className: 'toggle',
        title: 'Enemy bullets and bodies pass through you. Not saved or copied.',
      },
      invulnerable,
      'invulnerable',
    ),
    el(
      'label',
      {
        className: 'toggle',
        title: 'Silences every sound. Volume is under sound below. Not saved or copied.',
      },
      muted,
      'muted',
    ),
    controls,
  );
  panel.setAttribute('aria-label', 'Debug panel');
  document.body.append(panel);
  guardPanelInput(panel);

  let build: BuildControls | undefined;
  let numbers: TuningControls | undefined;
  const render = (): void => {
    build = buildControls(host.content, host);
    numbers = tuningControls(
      tuningSpec,
      host.tuning as unknown as LiveValues,
      defaults as unknown as LiveValues,
      host.onChange,
    );
    controls.replaceChildren(
      ...build.elements,
      el('h2', { textContent: 'Tuning' }),
      ...numbers.elements,
      el('h2', { textContent: 'Content' }),
      ...contentControls(host.content, original, host.onChange),
    );
  };
  render();

  copy.addEventListener('click', () => {
    // What the settings screen has set is not a change to the game's numbers.
    output.value = describeChanges(
      host.tuning,
      host.settled(),
      host.content,
      original,
      host.build(),
    );
    output.hidden = false;
    output.select();
    // The text also stays in the box, in case the browser refuses the clipboard.
    navigator.clipboard?.writeText(output.value).catch(() => undefined);
  });

  reset.addEventListener('click', () => {
    resetTuning(host.tuning, defaults);
    host.onReset();
    resetContent(host.content, original);
    output.hidden = true;
    render();
    host.onChange();
  });

  let timer: number | undefined;
  let isOpen = false;
  const refresh = (): void => {
    status.textContent = statusText(host);
    invulnerable.checked = host.invulnerable();
    muted.checked = host.muted();
    build?.sync();
    numbers?.sync();
    timer = window.setTimeout(refresh, host.tuning.debug.refreshMs);
  };
  const setOpen = (open: boolean): void => {
    isOpen = open;
    panel.hidden = !open;
    window.clearTimeout(timer);
    if (open) refresh();
    host.onLayout();
  };

  window.addEventListener('keydown', (event) => {
    if (event.code !== TOGGLE_KEY || event.repeat) return;
    // On some keyboard layouts this key types a digit, which a number box
    // needs more than the toggle does.
    if (isNumberBox(event.target) && /^[0-9]$/.test(event.key)) return;
    event.preventDefault();
    setOpen(!isOpen);
  });
  setOpen(startOpen);
}

function statusText(host: DebugPanelHost): string {
  const { fps, renderer, picture, frames, bullets, stress, enemies, sound, mech, offline } =
    host.status();
  const ms = (value: number): string => value.toFixed(2).padStart(6);
  return [
    `seed ${host.seed()}`,
    `${Math.round(fps)} fps · ${renderer}`,
    picture
      ? `3D: ${picture.quality} · ${picture.calls} calls · ${Math.round(picture.triangles / 1000)}k triangles`
      : '3D: starting',
    `work ${ms(frames.workMean)} ms  p95 ${ms(frames.workP95)}`,
    `gap  ${ms(frames.gapMean)} ms  p95 ${ms(frames.gapP95)}`,
    `bullets ${bullets.enemy + bullets.player} · enemy ${bullets.enemy} · yours ${bullets.player}`,
    `enemies ${enemies}`,
    sound,
    ...(mech ? budgetLines(mech) : []),
    ...(offline.length > 0 ? [`offline ${offline.join(', ')}`] : []),
    ...(stress > 0 ? [`stress ${stress}`] : []),
    ...(host.invulnerable() ? ['you cannot be hit'] : []),
  ].join('\n');
}

/**
 * The build's budgets: power drawn of what the core supplies, the standing
 * heat, and weight of what the legs carry, with the speed it leaves.
 */
function budgetLines({ budget, speedShare }: MechStats): string[] {
  const over = powerLeft(budget) < 0 ? ', over' : '';
  const slowed = speedShare < 1 ? ` · speed ${Math.round(speedShare * 100)}%` : '';
  return [
    `power ${budget.powerDraw}/${budget.powerSupply}${over} · heat load ${budget.heatLoad}`,
    `weight ${budget.weight}/${budget.carry}${slowed}`,
  ];
}
