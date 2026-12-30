/**
 * Shapes of the game's content files (architecture rule 4). Every file in
 * src/data is checked against these when the game loads, so a typo or a
 * missing field stops the game with a clear console error instead of
 * misbehaving quietly. Strict objects reject unknown keys for the same reason.
 *
 * The types the rest of the game uses come from these schemas, so a schema
 * and its type can never disagree.
 */

// Patterns and enemies, parts and builds, loot, rooms and a run each have a
// file of their own.
export * from './couplingSchemas';
export * from './enemySchemas';
export * from './families';
export * from './lootSchemas';
export * from './modSchemas';
export * from './partSchemas';
export * from './roomSchemas';
export * from './runSchemas';
export * from './threatSchemas';
export * from './upgradeSchemas';
