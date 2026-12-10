/**
 * Fault Field public surface. Importing this module does NOT load three.js: the engine is imported
 * dynamically by <FaultField>. Import `./engine` directly only from client code that is itself lazy.
 */
export { FaultField, type FaultFieldHandle, type FaultFieldProps, type FieldMode } from './fault-field';
export { StaticField } from './static-field';
export type { FieldSeverity, FieldState, FieldStats, FaultFieldOptions } from './engine';
export type { TierName } from './tiers';
