import { PALETTES } from '../config/palettes';
import type { SpecGroups } from '../config/spec';
import { defaultTuning, tuningSpec, type Tuning } from '../config/tuning';
import type { Settings } from './settings';

/**
 * Works the settings into the live tuning, so that nothing that reads the
 * tuning has to know of them, and the debug panel shows what is in force.
 * Only what is in `change` is written, so a slider moved in the panel stays
 * where it is until its own setting changes.
 */
export function applySettings(change: Partial<Settings>, tuning: Tuning): void {
  const usual = defaultTuning();
  const { volume, effects, music, edge, shake, flashes, bullets, hudSize, assist, aimPull } =
    change;
  const { plainPhantoms, text } = change;
  if (volume !== undefined) tuning.sound.volume = usual.sound.volume * volume;
  if (effects !== undefined) tuning.sound.effects = usual.sound.effects * effects;
  if (music !== undefined) tuning.music.volume = usual.music.volume * music;
  if (aimPull !== undefined) tuning.pad.pull = usual.pad.pull * aimPull;
  if (assist !== undefined) tuning.enemies.bulletSpeed = usual.enemies.bulletSpeed * assist;
  if (edge !== undefined) {
    tuning.light.edgeDrain = usual.light.edgeDrain * edge;
    tuning.light.edgeDark = usual.light.edgeDark * edge;
    tuning.veil.stillDrain = usual.veil.stillDrain * edge;
  }
  if (shake !== undefined) {
    tuning.camera.shake = shake ? usual.camera.shake : 0;
    tuning.launchCamera.shake = shake ? usual.launchCamera.shake : 0;
    // A mech still leans the way it goes, but hardly sways, and never spins.
    tuning.body.amount = usual.body.amount * (shake ? 1 : tuning.body.calmShare);
    tuning.body.spins = shake ? usual.body.spins : 0;
  }
  if (flashes !== undefined) {
    // A hit still throws sparks, and what it cost still shows in the HUD.
    tuning.mech.hitFlashMs = flashes ? usual.mech.hitFlashMs : 0;
    tuning.husk.hitFlashMs = flashes ? usual.husk.hitFlashMs : 0;
    tuning.light.flashFloor = flashes ? usual.light.flashFloor : 0;
    tuning.veil.burnMs = flashes ? usual.veil.burnMs : 0;
    tuning.fall.flash = flashes ? usual.fall.flash : 0;
    tuning.launchLight.flash = flashes ? usual.launchLight.flash : 0;
    // A push at a locked door still rattles it.
    tuning.fixtures.knockFlare = flashes ? usual.fixtures.knockFlare : 0;
    const dimmed = flashes ? 1 : tuning.grazeSpark.calmShare;
    tuning.grazeSpark.alpha = usual.grazeSpark.alpha * dimmed;
  }
  if (plainPhantoms !== undefined) tuning.phantoms.plain = plainPhantoms ? 1 : 0;
  if (bullets !== undefined) {
    const { enemy, player } = PALETTES[bullets];
    tuning.bullets.enemyColor = enemy;
    tuning.bullets.playerColor = player;
  }
  if (text !== undefined) tuning.words.scale = text === 'large' ? usual.words.largeScale : 1;
  if (hudSize !== undefined) {
    scaleSizes(tuning.hud, tuningSpec.hud, hudSize);
    scaleSizes(tuning.runHud, tuningSpec.runHud, hudSize);
  }
}

/** Sets every length in a group to `scale` times what it starts at. */
function scaleSizes(
  group: Record<string, number | string>,
  spec: SpecGroups[string],
  scale: number,
): void {
  for (const [key, entry] of Object.entries(spec)) {
    if (entry.kind === 'number' && entry.unit === 'px') group[key] = entry.value * scale;
  }
}
