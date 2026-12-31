import { isDown } from '../sim/armour';
import type { Enemy } from '../sim/enemy';
import type { World } from '../sim/world';

/** A boss that has just come, or has just been destroyed. */
export interface BossNews {
  readonly kind: 'entrance' | 'end';
  /** The boss's id in enemies.json. */
  readonly boss: string;
  /** Its bodies, as the simulation last had them. */
  readonly bodies: readonly Enemy[];
}

/**
 * Sees when a boss comes into a room, and when it is destroyed. The
 * simulation takes a boss away in the step it is destroyed in, so this keeps
 * the bodies it last saw.
 */
export class BossWatch {
  private world: World | null = null;
  private room = '';
  /** What has been told of this room. */
  private met = false;
  private fallen = false;
  private bodies: readonly Enemy[] = [];

  /**
   * Looks at the world, before each frame. Null while there is nothing new.
   * A fight or a fall that was going on already is no news.
   */
  look(world: World): BossNews | null {
    const { run, enemies } = world;
    if (!run || run.ended) return null;
    const room = `${run.sector} ${run.roomId}`;
    if (world !== this.world || room !== this.room) {
      this.met = this.fallen = false;
      this.bodies = [];
    }
    Object.assign(this, { world, room });
    const bosses = enemies.filter(({ def }) => def.rank === 'boss');
    if (bosses.length > 0) this.bodies = bosses;
    const [first] = bosses;
    let news: BossNews | null = null;
    if (first && !this.met) {
      this.met = true;
      news = { kind: 'entrance', boss: first.def.id, bodies: bosses };
    }
    // Nobody is there to see it if you went down with it.
    if (run.fall && !this.fallen && !isDown(world.player.armour)) {
      this.fallen = true;
      news = { kind: 'end', boss: run.fall.enemyId, bodies: this.bodies };
    }
    return news;
  }
}
