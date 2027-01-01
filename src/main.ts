import Phaser from 'phaser';
import { Codex } from './codex/codex';
import { defaultTuning, tuning } from './config/tuning';
import { loadBuiltInContent, type Content } from './data/content';
import { loadBuiltInMusic } from './data/musicContent';
import { loadBuiltInScenes } from './data/sceneContent';
import { leaveBoot } from './game/boot';
import { Cutscenes } from './game/cutscenes';
import { FrameStats } from './game/frameStats';
import { GameAudio } from './game/gameAudio';
import { GameScene } from './game/GameScene';
import { Hints } from './game/hints';
import { HudScene } from './game/HudScene';
import { Pictures } from './game/pictures';
import { rendererName } from './game/rendererName';
import { SceneFrame } from './game/sceneFrame';
import { scenesWanted } from './game/scenesWanted';
import { newSeed, seedFromUrl, showSeed } from './game/seedFromUrl';
import { SkipPress } from './game/skipPress';
import { exposeTestHook } from './game/testHook';
import { isBound } from './input/bindings';
import { keyLayout, readKeyLayout } from './input/layout';
import { inputNames, type InputNames } from './input/names';
import { launchFacts } from './launch/facts';
import { Launch } from './launch/launch';
import { loadBuiltInLaunches } from './launch/loadLaunches';
import { LaunchMemory } from './launch/memory';
import { Menus } from './menu/menus';
import { applySettings } from './save/applySettings';
import { LiveSettings } from './save/liveSettings';
import { Saves } from './save/saves';
import { SAVE_KEY, SaveStore } from './save/saveStore';
import type { Settings } from './save/settings';
import { offlineSlots, repairAll } from './sim/armour';
import { DEFAULT_BUILD_ID, fitPart, type Build, type MechStats, type SlotName } from './sim/build';
import { parseSeed } from './sim/rng';
import { visit } from './sim/run';
import { isSafe } from './sim/snapshot';
import { parseStress } from './sim/stress';
import { STEP_MS } from './sim/time';
import { gainScrap } from './sim/works';
import { statsOf } from './sim/world';
import { qualityFromQuery, type QualityLevel } from './stage/quality';
import { createDebugPanel } from './ui/debugPanel';

// Both fonts were asked for by the page and are on their way. The game draws text on canvases,
// which never asks for a font, so wait for them rather than draw in one font and then another.
// If one cannot be had the game starts anyway, and every word is then in the same fallback.
await Promise.allSettled(
  ['300 16px Montserrat', '600 16px "Barlow Condensed"'].map((font) => document.fonts.load(font)),
);

const query = new URLSearchParams(location.search);
// Throws if a content file is invalid: the game should not start on bad data.
const content = loadBuiltInContent();
// ?stress=N keeps N enemy bullets flying (see src/sim/stress.ts).
const stress = parseStress(query.get('stress'));
// ?quality=low, medium or high fixes how much the 3D picture draws.
const quality = qualityFromQuery(query.get('quality'));
const layers = {
  screen: byId('screen'),
  stage: byId('stage'),
  game: byId('game'),
  bay: byId('bay'),
};
// ?mode=sandbox is one room where Husks keep coming, for trying things out.
const mode = query.get('mode') === 'sandbox' || stress > 0 ? 'sandbox' : 'run';
const store = new SaveStore(() => localStorage);
const saves = new Saves(store, { tuning, content }, (world, start, resumed) => {
  scene.play(world);
  if (resumed) cutscenes.resume(world);
  if (start.keeping !== 'nothing') showSeed(start.seed);
});
const { seed, typed } = seedFromUrl(
  (own) => saves.waiting()?.seed === own || saves.totals().past.some((run) => run.seed === own),
);
const settings = new LiveSettings(saves, tuning, (change) => {
  if (change.quality) scene.currentPictures()?.choose(levelOf(change.quality));
  if (change.bullets) scene.applyTuning();
});
// Another tab may play too. Its key is null when the browser's storage is cleared.
window.addEventListener('storage', ({ key }) => {
  if (key !== SAVE_KEY && key !== null) return;
  store.reread();
  settings.reread();
  menus.refresh();
});
/** What the keys, or a controller's buttons, are called: whichever was touched last. */
const names = (): InputNames => inputNames(scene.device(), settings.read().keys, keyLayout());
void readKeyLayout();

const scene: GameScene = new GameScene(
  (controls) => {
    try {
      const ask = controls.askRefit.bind(controls);
      const level = quality ?? levelOf(settings.read().quality);
      return new Pictures(layers, tuning, level, ask, names, () => saves.couplings());
    } catch (error) {
      leaveBoot(true);
      layers.screen.append(noPicture());
      throw error;
    }
  },
  {
    screens: byId('menus'),
    keys: () => settings.read().keys,
    // Some browsers have no controllers, and some refuse them to a page in a frame.
    pads: () => navigator.getGamepads?.() ?? [],
  },
  {
    before: (world, beat) => cutscenes.update(world, beat),
    stepped: () => saves.step(),
    codex: () => {
      const world = scene.currentWorld();
      if (world && isSafe(world)) codex.open();
    },
    pause: () => menus.pause(),
    ready: () => {
      if (atTitle) menus.title();
    },
  },
);
const lessMotion = matchMedia('(prefers-reduced-motion: reduce)');
const still = (): boolean => lessMotion.matches;
const codex: Codex = new Codex(byId('menus'), {
  content,
  counts: () => saves.counts(),
  couplings: () => saves.couplings(),
  hold: (on) => scene.hold(codex, on),
  present: (screen) => scene.currentPictures()?.show(screen) ?? null,
  still,
  dragTurn: () => (tuning.refit.dragDeg * Math.PI) / 180,
  isKey: (code) => isBound(settings.read().keys, 'codex', code),
  names,
});
// ?launch=N fixes the draw of the launch's words, for the tests.
const launchSeed = parseSeed(query.get('launch'));
// ?launchstep=N makes every frame of it count for N milliseconds.
const launchStep = Number(query.get('launchstep')) || null;
const launch: Launch = new Launch({
  content,
  sets: loadBuiltInLaunches(),
  memory: new LaunchMemory(() => localStorage),
  host: byId('menus'),
  area: layers.screen,
  tuning: () => tuning,
  wanted: () => scenesWanted(settings.read(), query),
  facts: () => {
    const { past, runs } = saves.totals();
    return launchFacts(past, runs, content);
  },
  build: () =>
    scene.currentWorld()?.player.build ?? { ...content.builds.get(DEFAULT_BUILD_ID)!.slots },
  seed: () => launchSeed ?? newSeed(),
  present: (screen, cut) => void scene.currentPictures()?.show(screen, cut),
  hold: (on) => scene.hold(launch, on),
  still,
  bench: () => audio.bench(),
  pads: () => navigator.getGamepads?.() ?? [],
  keep: () => saves.step(),
  now: () => performance.now(),
  step: () => launchStep,
});
const menus: Menus = new Menus(byId('menus'), {
  content,
  saves,
  settings,
  tuning: () => tuning,
  world: () => scene.currentWorld(),
  hold: (on) => scene.hold(menus, on),
  present: (screen) => void scene.currentPictures()?.show(screen),
  // The list the focus was in may have been made afresh meanwhile.
  codex: () => codex.open(() => menus.refocus()),
  names,
  newSeed,
  still,
  summaryMs: () => tuning.runHud.summaryMs,
  textScale: () => tuning.words.scale,
  launch: (done) => launch.begin(done),
});
// Another tab may have learnt some of its own since.
const hints = new Hints(
  settings.read().hints,
  (learnt) => settings.write({ hints: [...new Set([...settings.read().hints, ...learnt])] }),
  tuning.words,
);
const hud = new HudScene(
  () => scene.currentWorld(),
  () => scene.pixelsPerPoint(),
  () => scene.view(),
  (world, frameMs) => {
    const now = names();
    // The name of the place comes first.
    const isEarly = world.run !== null && world.tick * STEP_MS < tuning.hints.waitMs;
    const hint = isEarly ? '' : hints.next(world, now, tuning.hints, frameMs);
    return { names: now, hint, named: cutscenes.hasNamed, held: scene.held || cutscenes.isDue };
  },
);
const audio = new GameAudio(tuning, loadBuiltInMusic(content.sectors));
// Before the game listens on the window itself, and after the sound does.
const skipPress = new SkipPress(layers.screen, () => cutscenes.skip());
const sceneFrame = new SceneFrame(layers.screen, () => game.canvas, tuning.scenes, tuning.words);
const cutscenes: Cutscenes = new Cutscenes({
  book: loadBuiltInScenes(),
  tuning,
  // ?landing= plays one landing at every arrival, by its id in scenes.json.
  always: query.get('landing'),
  wanted: () => scenesWanted(settings.read(), query),
  still,
  held: () => scene.held,
  hold: (on) => scene.hold(cutscenes, on),
  stage: () => scene.currentPictures() ?? null,
  heard: (sound) => audio.scene(sound),
  struck: (strength) => launch.struck(strength),
  ended: (skipped) => launch.landed(skipped),
  launching: () => launch.playing,
  launched: () => launch.takeWatched(),
  landings: () => settings.read().landings,
  keepLandings: (landings) => settings.write({ landings }),
  entrances: () => settings.read().entrances,
  keepEntrances: (entrances) => settings.write({ entrances }),
  listen: (on) => skipPress.wait(on),
  frame: (run, hint) => sceneFrame.show(run, hint),
});
const atTitle = begin();

/** The mech's numbers now, or null before the game has started. */
const mechNow = (): MechStats | null => {
  const world = scene.currentWorld();
  return world ? statsOf(world) : null;
};

/** The slots whose parts are offline now. */
const offlineNow = (): SlotName[] => {
  const world = scene.currentWorld();
  return world ? offlineSlots(world.player.armour) : [];
};

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  // The 3D picture lies under this canvas and shows through it.
  transparent: true,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: tuning.view.width,
    height: tuning.view.height,
  },
  // The game's sound uses the Web Audio API directly (gameAudio.ts), and opens
  // its audio context only in the first key press or click. Phaser's own
  // would open one at once, which the browser warns about.
  audio: { noAudio: true },
  // Later scenes draw on top.
  scene: [scene, hud],
});

// Times each frame from the start of Phaser's update to the end of its drawing.
// The panel shows the last few; the stress tests read longer runs.
const frames = new FrameStats(tuning.debug.frameLog);
game.events.on(Phaser.Core.Events.PRE_STEP, (time: number) =>
  frames.begin(time, performance.now()),
);
game.events.on(Phaser.Core.Events.POST_RENDER, () => frames.end(performance.now()));
// The page's own cover goes once the first frame, the title's or the room's, has been drawn.
game.events.once(Phaser.Core.Events.POST_RENDER, () => requestAnimationFrame(() => leaveBoot()));
game.events.on(Phaser.Core.Events.VISIBLE, () => frames.forgetLastFrame());

// Sound for what each frame's steps did, silent while the game waits in the background.
game.events.on(Phaser.Core.Events.POST_STEP, () => {
  const world = scene.currentWorld();
  const legs = scene.currentPictures()?.noise();
  audio.update(world, menus.atTitle, legs, launch.hasSound, cutscenes.isHushed(world));
  if (world) menus.update(world);
  saves.flush();
});
game.events.on(Phaser.Core.Events.BLUR, () => audio.pause());
game.events.on(Phaser.Core.Events.FOCUS, () => audio.resume());

// Shut, the panel is not needed to draw the title, and building its hundreds of fields takes
// over 100 ms here, so it waits until the first frame is drawn. Open, it changes the page's
// layout, so it comes at once.
const panelOpen = query.get('debug') === '1';
const startPanel = (): void =>
  createDebugPanel(
    {
      seed: () => scene.currentWorld()?.run?.seed ?? seed,
      tuning,
      content,
      status: () => ({
        fps: game.loop.actualFps,
        renderer: rendererName(game),
        picture: scene.currentPictures()?.report() ?? null,
        frames: frames.summary(tuning.debug.frameSamples),
        bullets: {
          enemy: scene.currentWorld()?.enemyBullets.count ?? 0,
          player: scene.currentWorld()?.playerBullets.count ?? 0,
        },
        stress,
        enemies: scene.currentWorld()?.enemies.length ?? 0,
        sound: audio.describe(),
        mech: mechNow(),
        offline: offlineNow(),
      }),
      // Stress mode starts with it on, until the world exists to say.
      invulnerable: () => scene.currentWorld()?.invulnerable ?? stress > 0,
      setInvulnerable: (on) => {
        const world = scene.currentWorld();
        if (world) world.invulnerable = on;
      },
      muted: () => audio.isMuted(),
      setMuted: (on) => audio.setMuted(on),
      build: () => scene.currentWorld()?.player.build,
      // The room resets to the build you pick too, so a loss does not undo it.
      // The panel may fit past the power limit, so any build can be tried; its
      // status says when a build is over.
      // A part fitted in place of an offline one works.
      setPart: (slot, id) => {
        const world = scene.currentWorld();
        if (!world) return;
        fitPart(world.startBuild, slot, id, content, { power: false });
        if (fitPart(world.player.build, slot, id, content, { power: false })) {
          world.player.armour.offline[slot] = false;
        }
      },
      repair: () => {
        const world = scene.currentWorld();
        if (world) repairAll(world.player.armour);
      },
      visit: (sector, kind, nth) => {
        const world = scene.currentWorld();
        if (world) visit(world, sector, kind, nth);
      },
      spawnEnemy: () => {
        const world = scene.currentWorld();
        if (world) world.spawner.requests += 1;
      },
      dropPart: () => {
        const world = scene.currentWorld();
        if (world) world.floor.requests += 1;
      },
      giveScrap: () => {
        const world = scene.currentWorld();
        if (world) gainScrap(world, tuning.scrap.upgradeCost);
      },
      onReset: () => settings.restore(),
      settled: () => {
        const own = defaultTuning();
        applySettings(settings.read(), own);
        return own;
      },
      onChange: () => scene.applyTuning(),
      onLayout: () => {
        if (!game.isBooted) return;
        // refresh() sizes the canvas from the parent size it measured last time,
        // so measure the parent first, or the canvas keeps the old width.
        game.scale.getParentBounds();
        game.scale.refresh();
      },
    },
    panelOpen,
  );
if (panelOpen) startPanel();
else game.events.once(Phaser.Core.Events.POST_RENDER, () => window.setTimeout(startPanel, 0));

exposeTestHook({
  state: () => {
    const state = scene.testState();
    if (!state) return null;
    const added = {
      renderer: rendererName(game),
      sound: audio.state(),
      codex: codex.report(),
      menu: menus.open,
      launch: launch.report(),
      cutscene: { ...cutscenes.report(), words: sceneFrame.text() },
    };
    return { ...state, ...added };
  },
  frames: (count) => frames.recent(count),
});

/**
 * Begins the game. An address that asks for something plays it at once: a
 * seed someone typed or linked to, which leaves the saved run alone; a build
 * or a mode; or with ?continue=1, the run left in progress. Any other opens
 * on the title, over a world nobody plays, and this returns true. So does the
 * address of the run in progress itself, whatever build it began with. No
 * address takes the place of that run: only the New run screen does.
 */
function begin(): boolean {
  if (mode === 'run' && query.get('continue') === '1' && saves.continueRun()) return false;
  const build = buildFromUrl(query.get('build'), content);
  const buildId = build ? query.get('build') : DEFAULT_BUILD_ID;
  // For trying a threat level without having won the ones before it.
  const level = Math.max(0, Math.trunc(Number(query.get('threat')) || 0));
  const waiting = saves.waiting();
  const asks = (key: string): boolean => query.has(key);
  const asked =
    typed ||
    stress > 0 ||
    ['mode', 'continue'].some(asks) ||
    (asks('build') && waiting?.seed !== seed);
  const keeping = !asked ? 'nothing' : typed || waiting ? 'codex' : 'run';
  saves.newRun({ seed, mode, stress, build, buildId, level, keeping });
  return !asked;
}

/** The level a choice of quality fixes, or null where the game is to guess. */
function levelOf(quality: Settings['quality']): QualityLevel | null {
  return quality === 'auto' ? null : quality;
}

/** What to show where the 3D picture cannot start, in place of a black page. */
function noPicture(): HTMLElement {
  const words = document.createElement('p');
  words.style.cssText =
    'position:absolute;inset:0;display:grid;place-items:center;margin:0;padding:2em;' +
    'background:#050506;color:#ecebe8;font:16px system-ui,sans-serif;text-align:center';
  words.textContent = 'Ironveil needs WebGL 2, which this browser does not have or has turned off.';
  return words;
}

/** One of the page's own elements, which index.html always has. */
function byId(id: string): HTMLElement {
  const element = document.getElementById(id);
  if (!element) throw new Error(`the page has no #${id}`);
  return element;
}

/**
 * ?build=id starts with that build from builds.json. An id it does not hold
 * starts with the default build, with a warning in the console.
 */
function buildFromUrl(id: string | null, content: Content): Build | undefined {
  if (id === null) return undefined;
  const def = content.builds.get(id);
  if (!def) console.warn(`no build "${id}" in builds.json: starting with the default`);
  return def && { ...def.slots };
}
