/**
 * Public surface of the stage. Importing from here never loads three.js (the engine is code-split and loaded
 * by the controller). Layer authors import three, ./glsl and ./types directly in their layer modules.
 */
export { Stage } from './stage';
export { StagePoster } from './poster';
export { useStageLayer, useStageEvent, useStageStatus, StageMode } from './hooks';
export { emitStageEvent, onStageEvent, rippleFrom, stageInput, type StageEventMap, type StageEventName } from './bus';
export { stage, defaultModeFor, type StageStatus } from './controller';
export { TIERS, chooseTier, type TierName, type TierSettings } from './quality';
export type { StageLayer, StageLayerFactory, StageContext, StageFrame, StageUniforms, StageSize, StageMode as StageModeName } from './types';
