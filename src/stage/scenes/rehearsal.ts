import type { World } from '../../sim/world';
import type { FightStage } from '../fightStage';
import type { StageView } from '../space';
import { beginScene, type SceneWish } from './begin';
import type { SceneRun } from './sceneRun';

/** How many moments of a cutscene are gone through, evenly spread over it, after its first. */
const MOMENTS = 3;

/**
 * Goes through a cutscene before it is seen, so that nothing is left to build,
 * or to wait for, when the picture is cut to it.
 */
export class Rehearsal {
  /** The one still to be gone through, or null. */
  wish: SceneWish | null = null;
  /** One that has been: what it is made of is kept on the graphics card until the same one has been seen. */
  private went: SceneRun | null = null;

  /** Goes through it on a stage whose room stands ready, and leaves no trace of it there. */
  run(fight: FightStage, world: World, alpha: number, view: StageView): void {
    const { wish } = this;
    if (!wish) return;
    this.wish = null;
    const run = beginScene(world, alpha, fight.space, fight.dust, wish);
    fight.hold(run);
    const step = (run.seconds * (1 - run.share)) / MOMENTS;
    for (let i = 0; i <= MOMENTS; i++, run.advance(step)) fight.draw(world, alpha, view, run);
    run.root.removeFromParent();
    fight.release(true, 1);
    fight.wipe();
    this.over();
    this.went = run;
  }

  /** The cutscene has been seen: what was kept for it can go. */
  over(): void {
    this.went?.dispose();
    this.went = null;
  }
}
