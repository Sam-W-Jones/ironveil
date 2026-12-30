import type { HeadPart, PatternDef } from '../data/schemas';
import type { MechStats } from './build';
import { flare } from './gear';
import { heatShare, looseShare } from './heat';
import { hurtNear } from './enemyHits';
import { clearBullets } from './pulse';
import type { SweepSettings } from './sweep';
import { headAs } from './worn';
import type { World } from './world';

/** The pyrometer: the hotter your arms run, the larger your shots. */

export type HeatStep = Extract<HeadPart, { behaviour: 'pyrometer' }>['steps'][number];

/** The step the heat is at now, or null below the first and with no pyrometer. */
export function hotStep({ player }: World, stats: MechStats): HeatStep | null {
  const steps: readonly HeatStep[] = headAs(stats, 'pyrometer')?.steps ?? [];
  const share = heatShare(player.weapon.heat, stats.heat);
  // They go from the coolest to the hottest.
  return steps.filter(({ at }) => share >= at).at(-1) ?? null;
}

/** A pattern as it is at this heat. */
export const hotPattern = (pattern: PatternDef, step: HeatStep): PatternDef => ({
  ...pattern,
  bulletRadius: pattern.bulletRadius * step.size,
  pierce: pattern.pierce + step.pierce,
  ...(pattern.lob && {
    lob: {
      ...pattern.lob,
      landRadius: pattern.lob.landRadius * Math.sqrt(step.size),
      landDamage: Math.round(pattern.lob.landDamage * step.damage),
    },
  }),
});

/** A blade reaches farther by a part of what a bullet grows by, or it would cross the room. */
export const sweepAt = (sweep: SweepSettings, { size, damage }: HeatStep): SweepSettings => ({
  ...sweep,
  radius: sweep.radius * (1 + (size - 1) * BLADE_GROWTH),
  damage: sweep.damage * damage,
});
const BLADE_GROWTH = 0.3;

/** Bloom: once the arms have cooled right down, the most heat they held goes out as a ring. Returns the hits. */
export function stepBloom(world: World, stats: MechStats): number {
  const { player, enemies, enemyBullets } = world;
  const { gear, weapon } = player;
  const bloom = headAs(stats, 'pyrometer')?.bloom;
  const share = bloom ? looseShare(weapon.heat, stats.heat) : 0;
  gear.peak = Math.max(gear.peak, share);
  if (!bloom || share > 0) return 0;
  const { peak } = gear;
  gear.peak = 0;
  if (peak < bloom.from) return 0;
  const { x, y } = player;
  clearBullets(enemyBullets, x, y, bloom.radius);
  flare(world, 'bloom', player, bloom.radius);
  return hurtNear(enemies, x, y, bloom.radius, Math.round(bloom.damage * peak));
}
