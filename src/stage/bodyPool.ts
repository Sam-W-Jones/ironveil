import type { Content } from '../data/content';
import type { EnemyDef } from '../data/schemas';
import type { MeshOptions } from '../models/bake';
import { bodyKey, makeBody, type EnemyBody } from './enemyBody';

/** The bodies of enemies that are gone, kept for the next of their kind. */
export class BodyPool {
  private readonly spare = new Map<string, EnemyBody[]>();

  /** A body for an enemy, or for the second of a pair: one that is done with, or a new one. */
  take(def: EnemyDef, second: boolean, content: Content, mesh: MeshOptions): EnemyBody {
    return this.spare.get(bodyKey(def, second))?.pop() ?? makeBody(def, content, mesh, second);
  }

  /** Takes one off the stage and keeps it under its `key`, from bodyKey. */
  put({ body, key }: { readonly body: EnemyBody; readonly key: string }): void {
    body.root.removeFromParent();
    const spare = this.spare.get(key) ?? [];
    spare.push(body);
    this.spare.set(key, spare);
  }

  clear(): void {
    for (const bodies of this.spare.values()) for (const body of bodies) body.dispose();
    this.spare.clear();
  }
}
