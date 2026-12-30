import { it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import { loadBuiltInContent } from '../../src/data/content';
import { repairAll } from '../../src/sim/armour';
import { bodyFits } from '../../src/sim/body';
import type { MapRoom } from '../../src/sim/map';
import { NO_INPUT } from '../../src/sim/player';
import { visit } from '../../src/sim/run';
import { bossOf } from '../../src/sim/runState';
import { createWorld, step } from '../../src/sim/world';

/** A mech that keeps right behind the Turnstile at one range and fires: how often is it hit? */

declare const process: { readonly env: Readonly<Record<string, string | undefined>> };

it('orbits', () => {
  const content = loadBuiltInContent();
  const choice = content.sectors[1].bosses.find((b) => b.encounterId === 'turnstile')!;
  const lines: string[] = [];
  for (const range of (process.env.RANGES ?? '160,220,300').split(',').map(Number)) {
    const { slots } = content.builds.get('heavy')!;
    const world = createWorld({
      seed: 5,
      tuning: defaultTuning(),
      content,
      mode: 'run',
      build: { ...slots },
      buildId: 'heavy',
    });
    const run = world.run!;
    visit(world, 1, 'start');
    const room = run.map.rooms.find((r) => r.kind === 'boss')! as {
      -readonly [K in keyof MapRoom]: MapRoom[K];
    };
    room.templateId = choice.roomId;
    room.encounterId = 'turnstile';
    visit(world, 1, 'boss');
    let began = -1;
    const byPhase: Record<number, number> = {};
    for (let i = 0; i < 400 * 60; i++) {
      if (run.phase === 'fighting' && began < 0) began = world.tick;
      if (began >= 0 && run.phase !== 'fighting') break;
      const boss = bossOf(world);
      if (boss && began >= 0) {
        const a = boss.facing + Math.PI;
        let x = boss.x + Math.cos(a) * range;
        let y = boss.y + Math.sin(a) * range;
        if (!bodyFits({ x, y }, 20, world.arena)) {
          x = world.player.x;
          y = world.player.y;
        }
        Object.assign(world.player, { x, y, prevX: x, prevY: y });
      }
      const before = world.tally.playerHits;
      step(world, { ...NO_INPUT, aimAt: boss ? { x: boss.x, y: boss.y } : null, fire: true });
      repairAll(world.player.armour);
      if (boss)
        byPhase[boss.phase] = (byPhase[boss.phase] ?? 0) + (world.tally.playerHits - before);
    }
    const s = (world.tick - began) / 60;
    lines.push(
      `range ${range}: ${run.phase === 'fighting' ? 'NOT WON' : 'won'} in ${s.toFixed(1)}s, hits by phase ${JSON.stringify(byPhase)}`,
    );
  }
  console.log('\n' + lines.join('\n'));
});
