import { describe, expect, it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import { loadBuiltInContent } from '../../src/data/content';
import { poseBay } from '../../src/launch/bayPose';
import { LaunchBay } from '../../src/launch/bayScene';
import { QUIRKS, type Look } from '../../src/launch/draw';
import { shotAt, shotOf } from '../../src/launch/shots';
import { beatsAt } from '../../src/launch/timeline';
import { wearOf } from '../../src/stage/wear';

const time = defaultTuning().launch;
const content = loadBuiltInContent();
const look: Look = { side: 1, gantry: 7, lamps: [1, 0.9, 0.8, 0.7], open: 1, sway: 0.3 };

describe('the beats of a launch', () => {
  const at = (ms: number, open = false) => beatsAt(ms, time, open);

  it('have not begun before the last line is read', () => {
    expect(at(-1)).toMatchObject({
      left: 0,
      right: 0,
      hatch: 0,
      hook: 0,
      drop: 0,
      swing: 0,
      shake: 0,
    });
  });

  it('let go of the clamps in turn, then open the hatch, then drop the mech', () => {
    const { clampLeftMs, clampRightMs, clampOpenMs, hatchAtMs, releaseAtMs } = time;
    expect(at(clampLeftMs + clampOpenMs / 2).left).toBeGreaterThan(0);
    expect(at(clampLeftMs + clampOpenMs / 2).right).toBe(0);
    expect(at(clampRightMs + clampOpenMs).right).toBe(1);
    expect(at(hatchAtMs - 1).hatch).toBe(0);
    expect(at(hatchAtMs + time.hatchOpenMs).hatch).toBe(1);
    expect(at(releaseAtMs - 1).drop).toBe(0);
    expect(at(releaseAtMs + 2000).drop).toBeGreaterThan(5);
    // Before the hatch is open the mech has not been let go.
    expect(clampRightMs).toBeGreaterThan(clampLeftMs);
    expect(releaseAtMs).toBeGreaterThan(hatchAtMs + time.hatchOpenMs);
  });

  it('only ever move forward: each share never goes back, and the mech falls further each moment', () => {
    let last = at(-1);
    for (let ms = 0; ms <= time.beatsMs; ms += 20) {
      const now = at(ms);
      for (const key of ['left', 'right', 'hatch', 'hook', 'drop'] as const) {
        expect(now[key], `${key} at ${ms}`).toBeGreaterThanOrEqual(last[key]);
      }
      last = now;
    }
  });

  it('has the mech gone from the picture, a long way down, before the beats end', () => {
    expect(at(time.beatsMs - time.fadeOutMs).drop).toBeGreaterThan(14);
  });

  it('lets the shake arrive after the clamp that caused it', () => {
    const { clampLeftMs, shakeLateMs } = time;
    expect(at(clampLeftMs + shakeLateMs / 2).shake).toBe(0);
    expect(at(clampLeftMs + shakeLateMs + 80).shake).toBeGreaterThan(0);
    expect(at(clampLeftMs + shakeLateMs + 80).shake).toBeLessThanOrEqual(time.shake);
  });

  it('has the hatch open from the first moment when it stood open', () => {
    expect(at(-1, true).hatch).toBe(1);
    expect(at(2000, true).hatch).toBe(1);
  });
});

describe('the shots', () => {
  it('are three: the mech hanging, the clamps and the hatch', () => {
    expect(shotAt(-5, time)).toBe('hang');
    expect(shotAt(0, time)).toBe('clamps');
    expect(shotAt(time.hatchAtMs, time)).toBe('hatch');
  });

  it('stand on the side the look names, and hardly move', () => {
    const hung = { top: 13, shoulder: 11, width: 7 };
    for (const name of ['hang', 'clamps', 'hatch'] as const) {
      const a = shotOf(name, 1, hung, 0, time.drift);
      const b = shotOf(name, -1, hung, 0, time.drift);
      expect(Math.sign(a.at[0])).not.toBe(Math.sign(b.at[0]));
      const later = shotOf(name, 1, hung, 3, time.drift);
      expect(Math.hypot(later.at[0] - a.at[0], later.at[2] - a.at[2])).toBeLessThan(1.5);
    }
  });
});

describe('the bay', () => {
  it("is built round each of the builds, from the mech's own size, and can be posed at any moment", () => {
    for (const [id, def] of content.builds) {
      for (const quirk of [null, ...QUIRKS]) {
        const bay = new LaunchBay(wearOf(def.slots, content), look, quirk, {
          shadow: false,
          decals: false,
        });
        expect(bay.hung.top, id).toBeGreaterThan(bay.hung.shoulder);
        expect(bay.clamps).toHaveLength(2);
        expect(bay.lamps).toHaveLength(4);
        expect(bay.second !== null).toBe(quirk === 'second-cradle');
        expect(bay.lamps.filter((lamp) => lamp.out)).toHaveLength(quirk === 'lamp-out' ? 1 : 0);
        for (const ms of [-1, 600, 1800, 3200, 4500]) {
          poseBay(bay, beatsAt(ms, time, quirk === 'hatch-open'), 2 + ms / 1000, time, false);
        }
        bay.dispose();
      }
    }
  });

  it('puts the mech where the clamps can reach it, and lets it fall out of the picture', () => {
    const bay = new LaunchBay(wearOf(content.builds.get('start')!.slots, content), look, null, {
      shadow: false,
      decals: false,
    });
    poseBay(bay, beatsAt(0, time, false), 2, time, false);
    const held = bay.holder.position.y;
    expect(held).toBeGreaterThan(bay.hung.top - 1);
    poseBay(bay, beatsAt(time.beatsMs, time, false), 6, time, false);
    expect(bay.holder.position.y).toBeLessThan(held - 14);
    bay.dispose();
  });

  it('stands still for one who asked for less motion', () => {
    const bay = new LaunchBay(wearOf(content.builds.get('start')!.slots, content), look, null, {
      shadow: false,
      decals: false,
    });
    const lit = () => bay.lamps.map((lamp) => lamp.light.intensity);
    poseBay(bay, beatsAt(-1, time, false), 1, time, true);
    const before = lit();
    poseBay(bay, beatsAt(-1, time, false), 9.3, time, true);
    expect(lit()).toEqual(before);
    expect(bay.holder.rotation.z).toBe(0);
    bay.dispose();
  });
});
