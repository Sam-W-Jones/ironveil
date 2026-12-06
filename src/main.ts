import Phaser from 'phaser';
import { tuning } from './config/tuning';
import { loadBuiltInContent } from './data/content';
import { GameScene } from './game/GameScene';
import { seedFromUrl } from './game/seedFromUrl';

const seed = seedFromUrl();
// Throws if a content file is invalid: the game should not start on bad data.
const content = loadBuiltInContent();

new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  backgroundColor: tuning.view.background,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: tuning.view.width,
    height: tuning.view.height,
  },
  // No sound until the placeholder-sound task, which uses the Web Audio API
  // directly. This also stops Phaser opening an audio context the browser
  // would warn about.
  audio: { noAudio: true },
  scene: [new GameScene(seed, content)],
});
