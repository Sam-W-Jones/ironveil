import { it } from 'vitest';
import { loadBuiltInContent } from '../../src/data/content';
import { bodyFits } from '../../src/sim/body';
import { spawnBullet } from '../../src/sim/bullets';
import { healthOf } from '../../src/sim/enemy';
import { Rng } from '../../src/sim/rng';
import { duel } from './bossDuel';
declare const process: { readonly env: Readonly<Record<string, string | undefined>> };

/** Shots of random size at random moments, and the mech put down in random places: does anything break? */
it('fuzz', () => {
  const content = loadBuiltInContent();
  const bad = new Map<string, number>();
  const note = (s: string): void => void bad.set(s, (bad.get(s) ?? 0) + 1);
  let ended = 0,
    fights = 0;
  for (const boss of ['drover', 'turnstile', 'twain']) {
    for (let seed = 1; seed <= Number(process.env.SEEDS ?? 25); seed++) {
      const rng = new Rng(seed * 31 + boss.length);
      const r = duel(content, {
        boss,
        level: seed % 3 === 0 ? 7 : 0,
        build: 'heavy',
        seed,
        player: 'bot',
        mend: true,
        limit: 90,
        onStep: (world) => {
          const es = world.enemies;
          const lead = es[0];
          if (lead && rng.next() < 0.004) {
            const x = 40 + rng.next() * (world.arena.width - 80);
            const y = 40 + rng.next() * (world.arena.height - 80);
            if (bodyFits({ x, y }, 12, world.arena))
              Object.assign(world.player, { x, y, prevX: x, prevY: y });
          }
          if (lead && rng.next() < 0.01) {
            const pick = es[Math.floor(rng.next() * es.length)]!;
            const dmg = healthOf(pick) * (rng.next() < 0.1 ? 0.5 : 0.02 + rng.next() * 0.1);
            spawnBullet(world.playerBullets, pick.x - pick.def.radius - 4, pick.y, 0, 600, 4, {
              range: 300,
              damage: dmg,
              pierce: 3,
            });
          }
          for (const e of es) {
            if (!Number.isFinite(e.x + e.y + e.harm)) note(`${boss}: NaN`);
            if (e.stun > 0 && e.attack?.kind !== 'charge') note(`${boss}: stun without a charge`);
            if (
              !e.def.flies &&
              !bodyFits(e, e.def.radius - 1, { ...world.arena, crates: [] } as never)
            )
              note(`${boss}: in cover`);
            if (e.pair) {
              const other = es.find((o) => o !== e && o.pair === e.pair);
              if (!other) note(`${boss}: one body`);
              else if (other.harm !== e.harm || other.phase !== e.phase)
                note(`${boss}: pair differs`);
            }
          }
        },
      });
      fights += 1;
      if (r.won) ended += 1;
    }
  }
  console.log(
    `\nFUZZ ${fights} fights, ${ended} won; ` +
      (bad.size === 0 ? 'all held' : JSON.stringify([...bad], null, 1)),
  );
});
