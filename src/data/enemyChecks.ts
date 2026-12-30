import { ContentError } from './checks';
import type { EnemyDef, PatternDef, TraitDef } from './schemas';

/** What the ids in one enemy may point at. */
interface Known {
  readonly patterns: ReadonlyMap<string, PatternDef>;
  readonly enemies: ReadonlyMap<string, EnemyDef>;
  readonly builds: ReadonlyMap<string, unknown>;
}

/** What enemies.json must get right that its shape alone cannot show: the ids it uses. */
export function checkEnemies({ patterns, enemies, builds }: Known): void {
  for (const enemy of enemies.values()) {
    const refuse = (message: string): never => {
      throw new ContentError(`enemies.json: ${enemy.id} ${message}`);
    };
    if ('mech' in enemy.model && !builds.has(enemy.model.mech)) {
      refuse(`is drawn as unknown build "${enemy.model.mech}"`);
    }
    for (const attack of [enemy, ...enemy.phases].flatMap(({ attacks }) => attacks)) {
      if (attack.kind === 'fire' && !patterns.has(attack.patternId)) {
        refuse(`uses unknown pattern "${attack.patternId}"`);
      }
      if (attack.kind !== 'summon') continue;
      const called = enemies.get(attack.enemyId);
      if (!called) return refuse(`calls in unknown enemy "${attack.enemyId}"`);
      // Its own summons would outlive the one who called them all.
      const calls = [called, ...called.phases].flatMap(({ attacks }) => attacks);
      if (called.rank === 'boss' || calls.some(({ kind }) => kind === 'summon')) {
        refuse(`calls in "${called.id}", which must be a common enemy that calls in none itself`);
      }
    }
  }
}

/** The same for elites.json: what one fires as it dies must be fit to be a burst. */
export function checkTraits(
  traits: ReadonlyMap<string, TraitDef>,
  patterns: ReadonlyMap<string, PatternDef>,
): void {
  for (const { id, burst, notWith } of traits.values()) {
    if (id === 'any') throw new ContentError('elites.json: "any" means one at random');
    for (const other of notWith) {
      if (other === id || !traits.has(other)) {
        throw new ContentError(
          `elites.json: ${id} is never paired with "${other}", which is no other trait`,
        );
      }
    }
    if (burst === undefined) continue;
    const pattern = patterns.get(burst);
    if (!pattern) throw new ContentError(`elites.json: ${id} uses unknown pattern "${burst}"`);
    if (pattern.volleys !== 1 || pattern.lob) {
      throw new ContentError(
        `elites.json: ${id} dies in "${burst}", which must be a single volley of bullets`,
      );
    }
  }
}
