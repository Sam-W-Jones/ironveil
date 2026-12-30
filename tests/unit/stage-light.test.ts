import { Color } from 'three';
import { describe, expect, it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import { loadBuiltInContent } from '../../src/data/content';
import { visit } from '../../src/sim/run';
import { spawnBullet } from '../../src/sim/bulletStore';
import type { World } from '../../src/sim/world';
import { FightMarks } from '../../src/stage/fightMarks';
import { spaceOf } from '../../src/stage/fightStage';
import { floorLook } from '../../src/stage/floorLook';
import { Glows, NEAR_SHARE } from '../../src/stage/glows';
import type { MarkLook } from '../../src/stage/marks';
import type { Moment } from '../../src/stage/moment';
import { sectorLight } from '../../src/stage/sectorLight';
import { makeRun } from './runWorlds';

const { sectors } = loadBuiltInContent();

const inSector = (sector: number): World => {
  const { world } = makeRun(3);
  visit(world, sector, 'fight');
  return world;
};

/** Relative luminance, as WCAG defines it. */
const luminance = ({ r, g, b }: Color): number => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/** The colours the floor paints itself in, before the tone mapping darkens them: as in floor.ts. */
function untoned(colour: Color): Color {
  const least = Math.min(colour.r, colour.g, colour.b);
  const lift = (least < 0.04 ? 0.4 * Math.sqrt(least) : least + 0.04) - least;
  return new Color(colour.r + lift, colour.g + lift, colour.b + lift);
}

/** What three.js's neutral tone mapping makes of a dark colour. */
function toned({ r, g, b }: Color): Color {
  const least = Math.min(r, g, b);
  const offset = least < 0.08 ? least - 6.25 * least * least : 0.04;
  return new Color(r - offset, g - offset, b - offset);
}

describe("each sector's light", () => {
  it('differs from the last, and the way down is the way into the dark', () => {
    const lights = sectors.map(({ light }) => light);
    for (let i = 1; i < lights.length; i++) {
      expect(lights[i]!.key).toBeLessThan(lights[i - 1]!.key);
      expect(lights[i]!.floor).toBeLessThan(lights[i - 1]!.floor);
      expect(lights[i]!.lamp).toBeGreaterThan(lights[i - 1]!.lamp);
    }
  });

  it('lights the floor by its share, and leaves the sandbox alone', () => {
    const tuning = defaultTuning();
    const brightness = sectors.map((_, i) => luminance(new Color(floorLook(inSector(i)).litColor)));
    const own = luminance(new Color(tuning.floor.litColor));
    sectors.forEach(({ light }, i) => {
      // Hex colours are coarse this near black.
      expect(brightness[i]! / own).toBeCloseTo(light.floor, 1);
    });
  });

  it('never makes the floor so bright that bullets are lost on it', () => {
    const { bullets, light, stage } = defaultTuning();
    sectors.forEach((sector, i) => {
      const floor = untoned(new Color(floorLook(inSector(i)).litColor));
      const lamp = new Color(light.lampColor).multiplyScalar(light.lampFloor * sector.light.lamp);
      // Where both of the lamp's pools are at their brightest.
      for (const share of [NEAR_SHARE, 1]) {
        floor.r *= 1 + lamp.r * share;
        floor.g *= 1 + lamp.g * share;
        floor.b *= 1 + lamp.b * share;
      }
      const lit = luminance(toned(floor.multiplyScalar(stage.exposure)));
      for (const bullet of [bullets.enemyColor, bullets.playerColor]) {
        const contrast = (luminance(new Color(bullet)) + 0.05) / (lit + 0.05);
        expect(contrast, `${bullet} in ${sector.name}`).toBeGreaterThanOrEqual(3);
      }
    });
  });
});

describe('the light that moves', () => {
  const lay = (world: World) => {
    const { tuning } = world;
    const marks = new FightMarks(spaceOf(tuning.stage));
    const floor: { x: number; y: number; radius: number; look: MarkLook }[] = [];
    marks.onFloor = (x, y, radius, look) => void floor.push({ x, y, radius, look });
    const moment = { world, tuning, marks, space: spaceOf(tuning.stage), alpha: 1 } as Moment;
    return { marks, floor, moment, glows: new Glows() };
  };

  it('is a lamp in the dark only, pointing where you aim', () => {
    const lit = sectors.map((_, i) => {
      const world = inSector(i);
      const { glows, marks, moment } = lay(world);
      world.player.aim = 0;
      glows.carry(500, 400, sectorLight(world), moment);
      if (sectorLight(world).lamp > 0) expect(glows.lamp.position.x).toBeGreaterThan(500);
      return { strength: glows.lamp.intensity, pools: marks.lit };
    });
    expect(lit[0]).toEqual({ strength: 0, pools: 0 });
    expect(lit[2]!.pools).toBe(2);
    expect(lit[2]!.strength).toBeGreaterThan(lit[1]!.strength);
  });

  it('falls under every bullet, and one bullet is as bright as the floor gets', () => {
    const world = inSector(0);
    const { glows, floor, moment } = lay(world);
    spawnBullet(world.enemyBullets, 300, 300, 0, 100, 5);
    spawnBullet(world.playerBullets, 700, 300, 0, 100, 3);
    glows.shots(moment);
    expect(floor.map(({ x, y }) => [x, y])).toEqual([
      [700, 300],
      [300, 300],
    ]);
    // Marks that cover meet at their own colour however many overlap. Marks that add light do not.
    for (const { look } of floor) expect(look.light ?? 0).toBe(0);
    const { bullets } = world.tuning;
    const haze = floor[1]!.look.colour;
    const contrast = (luminance(new Color(bullets.enemyColor)) + 0.05) / (luminance(haze) + 0.05);
    expect(contrast).toBeGreaterThan(3);
  });
});
