import Phaser from 'phaser';
import { Codex } from './codex/codex';
import { tuning } from './config/tuning';
import { loadBuiltInContent, type Content } from './data/content';
import { FrameStats } from './game/frameStats';
import { GameAudio } from './game/gameAudio';
import { GameScene } from './game/GameScene';
import { HudScene } from './game/HudScene';
import { Pictures } from './game/pictures';
import { rendererName } from './game/rendererName';
import { newSeed, seedFromUrl, showSeed } from './game/seedFromUrl';
import { exposeTestHook } from './game/testHook';
import { Saves } from './save/saves';
import { SaveStore } from './save/saveStore';
import { offlineSlots, repairAll } from './sim/armour';
import { fitPart, type Build, type MechStats, type SlotName } from './sim/build';
import { statsOf } from './sim/world';
import { visit } from './sim/run';
import { isCalm } from './sim/snapshot';
import { parseStress } from './sim/stress';
import { qualityFromQuery } from './stage/quality';
import { createDebugPanel } from './ui/debugPanel';
import { Summary } from './ui/summary';

const { seed, typed } = seedFromUrl();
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
const scene = new GameScene(
  (controls) => {
    try {
      return new Pictures(layers, tuning, quality, (keys) => controls.askRefit(keys));
    } catch (error) {
      layers.screen.append(noPicture());
      throw error;
    }
  },
  {
    stepped: () => saves.step(),
    codex: () => {
      const world = scene.currentWorld();
      if (world && isCalm(world)) codex.open();
    },
  },
);
const saves = new Saves(new SaveStore(() => localStorage), { tuning, content }, (world, start) => {
  scene.play(world);
  showSeed(start.seed);
});
const lessMotion = matchMedia('(prefers-reduced-motion: reduce)');
const codex: Codex = new Codex(byId('menus'), {
  content,
  counts: () => saves.counts(),
  hold: (on) => scene.hold(codex, on),
  present: (screen) => scene.currentPictures()?.show(screen) ?? null,
  still: () => lessMotion.matches,
  dragTurn: () => (tuning.refit.dragDeg * Math.PI) / 180,
});
const hud = new HudScene(
  () => scene.currentWorld(),
  () => scene.pixelsPerPoint(),
  () => scene.view(),
);
const audio = new GameAudio(tuning);
const summary = new Summary(
  byId('menus'),
  {
    again: () => saves.again(newSeed()),
    same: () => saves.again(),
  },
  () => tuning.runHud.summaryMs,
);
begin();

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
game.events.on(Phaser.Core.Events.VISIBLE, () => frames.forgetLastFrame());

// Sound for what each frame's steps did, silent while the game waits in the background.
game.events.on(Phaser.Core.Events.POST_STEP, () => {
  const world = scene.currentWorld();
  audio.update(world);
  if (world) summary.update(world);
  saves.flush();
});
game.events.on(Phaser.Core.Events.BLUR, () => audio.pause());
game.events.on(Phaser.Core.Events.FOCUS, () => audio.resume());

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
    visit: (sector, kind) => {
      const world = scene.currentWorld();
      if (world) visit(world, sector, kind);
    },
    spawnEnemy: () => {
      const world = scene.currentWorld();
      if (world) world.spawner.requests += 1;
    },
    dropPart: () => {
      const world = scene.currentWorld();
      if (world) world.floor.requests += 1;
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
  query.get('debug') === '1',
);

exposeTestHook({
  state: () => {
    const state = scene.testState();
    if (!state) return null;
    const added = { renderer: rendererName(game), sound: audio.state(), codex: codex.report() };
    return { ...state, ...added };
  },
  frames: (count) => frames.recent(count),
});

/**
 * Begins the game, until there is a title screen to ask: with ?continue=1 it
 * takes up the run left in progress, if there is one, and otherwise it starts
 * a new one. A seed someone typed or linked to leaves the saved run alone.
 */
function begin(): void {
  if (mode === 'run' && query.get('continue') === '1' && saves.continueRun()) return;
  const build = buildFromUrl(query.get('build'), content);
  saves.newRun({ seed, mode, stress, build, keeping: typed ? 'codex' : 'run' });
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
