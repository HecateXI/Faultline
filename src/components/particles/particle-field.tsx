'use client';
/**
 * React bindings for the particle engine. None of these load three.js: the layer module is imported lazily
 * by the stage (after first paint, on idle) through useStageLayer.
 *
 *   const field = useParticleDirector({ sequence: HERO_SEQUENCE, scan: true });
 *   <ParticleField director={field} className="absolute inset-0" />     // reserves the space, aria-hidden
 *   field.setFormation('symbol'); field.pulse(buttonEl); field.fracture(el, 'high', 'confirmed');
 */
import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';
import { useStageLayer, useStageStatus } from '@/components/stage/hooks';
import type { StageMode } from '@/components/stage/types';
import { ParticleDirector, type DirectorOptions } from './director';
import { ParticleStill } from './still';
import type { FormationName } from './types';

/** The hero's continuous evolution (each holds ~6.5 s, morphs ~2.8 s). */
export const HERO_SEQUENCE: FormationName[] = ['waves', 'streams', 'orbit', 'fracture', 'lattice', 'symbol'];

/** One director for the component's lifetime. Options are read once (call methods to change state later). */
export function useParticleDirector(options: DirectorOptions = {}): ParticleDirector {
  const [director] = useState(() => new ParticleDirector(options));
  useEffect(() => director.connect(), [director]);
  return director;
}

export interface ParticleFieldProps {
  director: ParticleDirector;
  className?: string;
  style?: CSSProperties;
  /** Layer id (default 'particles'), compositing order (default 140), share of the tier budget (default 1). */
  id?: string;
  order?: number;
  share?: number;
  /** Stage modes to run in (default ['full']; the live scan page may pass ['full', 'calm']). */
  modes?: StageMode[];
  /** Shown when the stage is static or float render targets are missing. Default: a 2D still of the symbol. */
  still?: ReactNode | 'none';
  children?: ReactNode;
}

/**
 * The anchor of a particle layer: a box in the page that the sculpture is fitted to (its height spans world
 * y -1..1). Reserve its size in CSS (no layout shift); keep real content in the DOM. The layer pauses while the
 * box is offscreen.
 */
export function ParticleField({ director, className, style, id, order, share, modes, still, children }: ParticleFieldProps) {
  const ref = useRef<HTMLDivElement>(null);
  const modeKey = modes?.join(',') ?? 'full';
  useStageLayer(() => import('./layer').then((m) => m.createParticleLayer(ref.current!, director, {
    id, order, share, modes: modeKey.split(',') as StageMode[],
  })), [director, id, order, share, modeKey]);
  const stage = useStageStatus();
  const status = useSyncExternalStore((fn) => director.onStatus(fn), () => director.status, () => 'pending' as const);
  const showStill = (stage.state === 'static' || status === 'unsupported') && still !== 'none';
  return (
    <div ref={ref} className={className} style={style} aria-hidden="true" data-particle-field={id ?? 'particles'}>
      {showStill ? (still ?? <ParticleStill />) : null}
      {children}
    </div>
  );
}
