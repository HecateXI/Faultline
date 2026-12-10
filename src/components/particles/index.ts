/**
 * Public surface of the particle engine. Importing from here never loads three.js (the layer is code-split and
 * loaded by the stage). Documentation: ./README.md.
 */
export { ParticleField, useParticleDirector, HERO_SEQUENCE, type ParticleFieldProps } from './particle-field';
export { ParticleStill } from './still';
export { ParticleDirector, MAX_NODES, MAX_LINKS, MAX_FRACTURES, MAX_PULSES, type DirectorOptions } from './director';
export {
  FORMATIONS, DATA_FORMATIONS, type FormationName, type FormationOptions, type MorphOrder, type Region, type Severity,
  type Certainty, type GraphNodeInput, type GraphNodeView, type ParticleStats,
} from './types';
