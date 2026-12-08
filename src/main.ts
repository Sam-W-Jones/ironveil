import Phaser from 'phaser';
import { tuning } from './config/tuning';
import { loadBuiltInContent } from './data/content';
import { FrameStats } from './game/frameStats';
import { GameAudio } from './game/gameAudio';
import { GameScene } from './game/GameScene';
import { HudScene } from './game/HudScene';
import { rendererName } from './game/rendererName';
import { seedFromUrl } from './game/seedFromUrl';
import { exposeTestHook } from './game/testHook';
import { parseStress } from './sim/stress';
import { createDebugPanel } from './ui/debugPanel';

const seed = seedFromUrl();
const query = new URLSearchParams(location.search);
// Throws if a content file is invalid: the game should not start on bad data.
const content = loadBuiltInContent();
// ?stress=N keeps N enemy bullets flying (see src/sim/stress.ts).
const stress = parseStress(query.get('stress'));
const scene = new GameScene(seed, content, stress);
const hud = new HudScene(() => scene.currentWorld());
const audio = new GameAudio(tuning);

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  backgroundColor: tuning.view.background,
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
game.events.on(Phaser.Core.Events.POST_STEP, () => audio.update(scene.currentWorld()?.tally));
game.events.on(Phaser.Core.Events.BLUR, () => audio.pause());
game.events.on(Phaser.Core.Events.FOCUS, () => audio.resume());

createDebugPanel(
  {
    seed,
    tuning,
    content,
    status: () => ({
      fps: game.loop.actualFps,
      renderer: rendererName(game),
      frames: frames.summary(tuning.debug.frameSamples),
      bullets: {
        enemy: scene.currentWorld()?.enemyBullets.count ?? 0,
        player: scene.currentWorld()?.playerBullets.count ?? 0,
      },
      stress,
      enemies: scene.currentWorld()?.enemies.length ?? 0,
      sound: audio.describe(),
    }),
    // Stress mode starts with it on, until the world exists to say.
    invulnerable: () => scene.currentWorld()?.invulnerable ?? stress > 0,
    setInvulnerable: (on) => {
      const world = scene.currentWorld();
      if (world) world.invulnerable = on;
    },
    muted: () => audio.isMuted(),
    setMuted: (on) => audio.setMuted(on),
    spawnEnemy: () => {
      const world = scene.currentWorld();
      if (world) world.spawner.requests += 1;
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
    return state && { ...state, renderer: rendererName(game), sound: audio.state() };
  },
  frames: (count) => frames.recent(count),
});
