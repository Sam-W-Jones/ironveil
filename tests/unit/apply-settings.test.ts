import { describe, expect, it } from 'vitest';
import { PALETTES } from '../../src/config/palettes';
import { defaultTuning } from '../../src/config/tuning';
import { shakeOf } from '../../src/game/cameraShake';
import { applySettings } from '../../src/save/applySettings';
import { SettingsSchema } from '../../src/save/settings';

const usual = defaultTuning();

describe('the settings at work', () => {
  it('change nothing as they start', () => {
    const tuning = defaultTuning();
    applySettings(SettingsSchema.parse({}), tuning);
    expect(tuning).toEqual(usual);
  });

  it('come back to the usual however often they are turned', () => {
    const tuning = defaultTuning();
    for (const volume of [0.3, 0, 0.7, 1]) applySettings({ volume }, tuning);
    for (const hudSize of [1.5, 1.25, 1] as const) applySettings({ hudSize }, tuning);
    applySettings(
      { flashes: false, shake: false, bullets: 'redGreen', edge: 0, plainPhantoms: true },
      tuning,
    );
    expect(tuning.phantoms.plain).toBe(1);
    expect(tuning.bullets.enemyColor).toBe(PALETTES.redGreen.enemy);
    expect(tuning.mech.hitFlashMs + tuning.camera.shake + tuning.light.edgeDrain).toBe(0);
    // The launch follows them too.
    expect(tuning.launchLight.flash + tuning.launchCamera.shake).toBe(0);
    // A locked door still rattles when it is pushed at, but does not flare.
    expect(tuning.fixtures.knockFlare).toBe(0);
    expect(tuning.fixtures.knockPx).toBe(usual.fixtures.knockPx);
    // The spark of a near miss tells you something, so it is dimmed and not taken away.
    expect(tuning.grazeSpark.alpha).toBeGreaterThan(0);
    expect(tuning.grazeSpark.alpha).toBeLessThan(usual.grazeSpark.alpha / 2);
    applySettings(
      { flashes: true, shake: true, bullets: 'standard', edge: 1, plainPhantoms: false },
      tuning,
    );
    expect(tuning).toEqual(usual);
  });

  it('leave alone what the debug panel set, until their own setting changes', () => {
    const tuning = defaultTuning();
    tuning.sound.volume = 0.05;
    applySettings({ music: 0.5 }, tuning);
    expect(tuning.sound.volume).toBe(0.05);
    expect(tuning.music.volume).toBeCloseTo(usual.music.volume / 2, 9);
  });

  it('make the whole HUD larger, and nothing but its lengths', () => {
    const tuning = defaultTuning();
    applySettings({ hudSize: 1.5 }, tuning);
    expect(tuning.hud.barWidth).toBe(usual.hud.barWidth * 1.5);
    expect(tuning.runHud.bannerSize).toBe(usual.runHud.bannerSize * 1.5);
    expect(tuning.runHud.bannerMs).toBe(usual.runHud.bannerMs);
    expect(tuning.hud.textColor).toBe(usual.hud.textColor);
    // At its largest, the boss's bar still fits between the two corners.
    const { bossWidth } = tuning.runHud;
    const side = tuning.hud.margin + tuning.hud.labelWidth;
    expect(bossWidth).toBeLessThan(tuning.view.width - 2 * side);
  });
});

describe('the shake', () => {
  const { camera } = usual;
  it('is a few pixels that settle, and none before a hit or with it off', () => {
    expect(shakeOf(null, 100, camera)).toEqual({ x: 0, y: 0 });
    expect(shakeOf(0, 100, { ...camera, shake: 0 })).toEqual({ x: 0, y: 0 });
    let last = Infinity;
    for (let since = 0; since < 60; since++) {
      const { x, y } = shakeOf(since, 100 + since, camera);
      const most = camera.shake * Math.max(0, 1 - (since * 1000) / 60 / camera.shakeMs) ** 2;
      expect(Math.hypot(x, y)).toBeLessThanOrEqual(most + 1e-9);
      expect(most).toBeLessThanOrEqual(last);
      last = most;
    }
    expect(shakeOf(60, 160, camera)).toEqual({ x: 0, y: 0 });
  });
});
