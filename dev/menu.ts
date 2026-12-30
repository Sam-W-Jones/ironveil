import { loadBuiltInContent } from '../src/data/content';
import { defaultTuning } from '../src/config/tuning';
import { DEFAULT_BINDINGS } from '../src/input/bindings';
import { inputNames } from '../src/input/names';
import { howToPlay } from '../src/menu/howToPlayModel';
import { howToPlayScreen } from '../src/menu/howToPlayScreen';
import { MenuHost, type MenuScreen } from '../src/menu/menuHost';
import '../src/menu/menu.css';
import { newRunScreen } from '../src/menu/newRunScreen';
import { pauseScreen, titleScreen } from '../src/menu/screens';
import { settingsScreen } from '../src/menu/settingsScreen';
import { SettingsSchema, type Settings } from '../src/save/settings';
import '../src/ui/fonts.css';

/** The menus on their own, with made-up runs: ?screen=title, pause, new, how or settings. */
const query = new URLSearchParams(location.search);
const host = document.getElementById('menus')!;
const menus = new MenuHost(host, (top) => (document.body.dataset.top = top?.name ?? ''));
let settings: Settings = SettingsSchema.parse({});
const { builds, sectors } = loadBuiltInContent();

const openSettings = (): void =>
  menus.open(
    settingsScreen(
      { read: () => settings, write: (change) => (settings = { ...settings, ...change }) },
      () => menus.close(),
    ),
  );
const openHow = (): void =>
  menus.open(
    howToPlayScreen(
      () => howToPlay(defaultTuning(), settings.keys, sectors.length),
      () => menus.close(),
    ),
  );
const openNew = (): void =>
  menus.open(
    newRunScreen(
      () =>
        [...builds.values()].flatMap(({ id, start }) =>
          start
            ? [{ id, ...start, closed: id === 'heavy' ? 'Opens when the Loom falls' : null }]
            : [],
        ),
      () => true,
      {
        look: (id) => (document.body.dataset.look = id),
        begin: (id, seed) => (document.body.dataset.begun = `${id} ${seed}`),
        close: () => menus.close(),
      },
    ),
  );
const nothing = (): void => undefined;
const waiting = {
  seed: 7,
  sector: 2,
  sectors: 3,
  place: 'Middle Halls',
  steps: 29_500,
  kills: 80,
  level: 2,
  build: builds.get('light')!.slots,
};
const screens: Readonly<Record<string, () => void>> = {
  title: () =>
    menus.open(
      titleScreen(
        { resume: nothing, begin: openNew, codex: nothing, settings: openSettings, how: openHow },
        () => ({ waiting, runs: 12, wins: 2, best: 50_600, keeps: true }),
      ),
    ),
  pause: () => {
    const screen: MenuScreen = pauseScreen(
      {
        resume: nothing,
        settings: openSettings,
        how: openHow,
        codex: nothing,
        leave: nothing,
        end: nothing,
      },
      () => inputNames('keys', DEFAULT_BINDINGS),
      () => true,
      () => true,
    );
    menus.open(screen);
  },
  settings: openSettings,
  how: openHow,
  new: openNew,
};
(screens[query.get('screen') ?? 'title'] ?? openNew)();
document.body.dataset.ready = '1';
