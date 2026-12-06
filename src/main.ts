import Phaser from 'phaser';
import { tuning } from './config/tuning';
import { BootScene } from './game/BootScene';
import { seedFromUrl } from './game/seedFromUrl';

const seed = seedFromUrl();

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
  // No sound until Phase 1, which uses the Web Audio API directly. This also
  // stops Phaser opening an audio context the browser would warn about.
  audio: { noAudio: true },
  scene: [new BootScene(seed)],
});
