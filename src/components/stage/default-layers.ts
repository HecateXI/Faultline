/**
 * Global layers: registered once by the Stage on every page (subject to each layer's `modes`).
 * SHARED REGISTRATION FILE: the Aurora engine and Particle engine owners may edit their own entry here to swap
 * the placeholder for their layer (keep the ids). Page-specific layers do not belong here: register them from
 * the page with useStageLayer (see README.md).
 */
import type { StageLayerFactory } from './types';

export const DEFAULT_LAYERS: Array<{ id: string; load: StageLayerFactory }> = [
  {
    id: 'aurora',
    load: () => import('./layers/aurora-placeholder').then((m) => m.createAuroraPlaceholder()),
  },
];
