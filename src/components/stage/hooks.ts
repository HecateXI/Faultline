'use client';
/**
 * React bindings for the stage. Client-only; none of these load three.js.
 */
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { onStageEvent, type StageEventMap, type StageEventName } from './bus';
import { stage, type StageStatus } from './controller';
import type { StageLayerFactory, StageMode as Mode } from './types';

/**
 * Register a layer while the component is mounted. The factory runs once the engine is ready (and again after
 * a context loss); keep heavy imports inside it: `() => import('./my-layer').then((m) => m.createMyLayer(el))`.
 * Re-registers when `deps` change.
 */
export function useStageLayer(factory: StageLayerFactory, deps: readonly unknown[]) {
  const ref = useRef(factory);
  ref.current = factory;
  useEffect(() => stage.register(() => ref.current()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    deps);
}

/** Subscribe to a stage event while mounted. */
export function useStageEvent<K extends StageEventName>(type: K, handler: (detail: StageEventMap[K]) => void) {
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => onStageEvent(type, (d) => ref.current(d)), [type]);
}

/** Put the stage in a mode while mounted (e.g. <StageMode mode="calm" /> in a dense workspace). */
export function StageMode({ mode }: { mode: Mode }) {
  useEffect(() => stage.pushMode(mode), [mode]);
  return null;
}

const serverStatus: StageStatus = { state: 'idle', mode: 'full', staticReason: null, info: null };

/** The stage's state (idle | loading | running | static), mode and the reason for a static fallback. */
export function useStageStatus(): StageStatus {
  return useSyncExternalStore((fn) => stage.subscribe(fn), stage.getSnapshot, () => serverStatus);
}
