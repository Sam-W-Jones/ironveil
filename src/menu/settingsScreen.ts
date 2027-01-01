import { el } from '../bay/bayDom';
import { PALETTE_IDS, PALETTES } from '../config/palettes';
import { ACTIONS, bind, canBind, DEFAULT_BINDINGS, keyName, type Action } from '../input/bindings';
import { keyLayout } from '../input/layout';
import {
  ASSIST_SPEEDS,
  HUD_SIZES,
  QUALITY_CHOICES,
  TEXT_SIZES,
  type SettingName,
  type Settings,
} from '../save/settings';
import { frame } from './dom';
import type { MenuScreen } from './menuHost';
import { choice, entry, fixedRow, keyRow, slider, toggle, type Row } from './rows';

/** What the screen needs of the settings. */
export interface SettingsAccess {
  read(): Settings;
  /** Takes the change at once, and keeps it. */
  write(change: Partial<Settings>): void;
}

const ACTION_LABELS: Readonly<Record<Action, string>> = {
  up: 'Up',
  down: 'Down',
  left: 'Left',
  right: 'Right',
  dash: 'Dash',
  ability: 'Back part',
  interact: 'Use or pick up',
  codex: 'Codex',
};

const QUALITY_TEXT = { auto: 'Automatic', low: 'Low', medium: 'Medium', high: 'High' } as const;

const TEXT_TEXT = { normal: 'Normal', large: 'Large' } as const;

const percent = (value: number): string => `${Math.round(value * 100)}%`;

/** The settings. Every change shows at once behind it, and there is nothing to confirm. */
export function settingsScreen(settings: SettingsAccess, close: () => void): MenuScreen {
  const { root, body } = frame('settings', 'SETTINGS');
  body.classList.add('menu-columns');
  const rows: Row[] = [];
  /** The action whose key is being chosen. */
  let asking: Action | null = null;

  const column = (): HTMLElement => el('div', 'menu-column', {}, body);
  const group = (title: string, into: HTMLElement, ...made: Row[]): HTMLElement => {
    const section = el('section', 'menu-group', { 'aria-label': title }, into);
    el('h2', '', {}, section).textContent = title;
    section.append(...made.map((row) => row.root));
    rows.push(...made);
    return section;
  };
  const read =
    <K extends SettingName>(name: K) =>
    () =>
      settings.read()[name];
  const write =
    <K extends SettingName>(name: K) =>
    (value: Settings[K]) =>
      settings.write({ [name]: value });
  const share = (label: string, name: 'volume' | 'effects' | 'music' | 'edge' | 'aimPull'): Row =>
    slider(label, read(name), write(name));
  const flag = (label: string, name: 'shake' | 'flashes' | 'plainPhantoms' | 'cutscenes'): Row =>
    toggle(label, read(name), write(name));

  const left = column();
  group(
    'Sound',
    left,
    share('Volume', 'volume'),
    share('Effects', 'effects'),
    share('Music', 'music'),
  );
  group(
    'Picture',
    left,
    choice(
      'Quality',
      QUALITY_CHOICES.map((value) => ({ value, text: QUALITY_TEXT[value] })),
      read('quality'),
      write('quality'),
    ),
    choice(
      'Size of the display',
      HUD_SIZES.map((value) => ({ value, text: percent(value) })),
      read('hudSize'),
      write('hudSize'),
    ),
    choice(
      'Text',
      TEXT_SIZES.map((value) => ({ value, text: TEXT_TEXT[value] })),
      read('text'),
      write('text'),
    ),
    flag('Screen shake', 'shake'),
    flag('Flashes', 'flashes'),
    flag('Cutscenes', 'cutscenes'),
    share('Fading at the edge', 'edge'),
  );
  const right = column();
  group(
    'Bullets',
    right,
    choice(
      'Colours',
      PALETTE_IDS.map((value) => {
        const { label: text, enemy, player } = PALETTES[value];
        return { value, text, colours: [enemy, player] };
      }),
      read('bullets'),
      write('bullets'),
    ),
    choice(
      'Speed of enemy bullets',
      ASSIST_SPEEDS.map((value) => ({ value, text: percent(value) })),
      read('assist'),
      write('assist'),
    ),
    flag('Faint phantoms', 'plainPhantoms'),
  );
  const keys = group(
    'Controls',
    right,
    ...ACTIONS.map((action) =>
      keyRow(
        ACTION_LABELS[action],
        () => keyName(settings.read().keys[action], keyLayout()),
        () => {
          asking = action;
        },
      ),
    ),
    // The mouse is not a key, and cannot be given another job.
    fixedRow('Aim', 'Mouse'),
    fixedRow('Fire', 'Left mouse button'),
    fixedRow('Dash, also', 'Right mouse button'),
    share('Controller aim pull', 'aimPull'),
  );
  keys.append(
    entry('Put the keys back', () => {
      settings.write({ keys: { ...DEFAULT_BINDINGS } });
      refresh();
    }),
  );
  const back = entry('Back', close, 'Esc');
  back.classList.add('menu-back');
  root.querySelector('.menu-f')?.append(back);

  const refresh = (): void => {
    asking = null;
    for (const row of rows) row.refresh();
  };

  return {
    name: 'settings',
    root,
    enter: refresh,
    back() {
      if (asking) refresh();
      else close();
    },
    key({ code }) {
      if (!asking) return false;
      if (code === 'Escape') refresh();
      else if (canBind(code)) {
        settings.write({ keys: { ...bind(settings.read().keys, asking, code) } });
        refresh();
      }
      return true;
    },
    // Going to another entry gives up on choosing a key.
    focused(to) {
      if (asking && !to.classList.contains('waiting')) refresh();
    },
  };
}
