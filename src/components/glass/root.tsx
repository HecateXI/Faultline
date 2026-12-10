'use client';
/**
 * <GlassRoot/>: installs the Liquid Glass engine for the whole page (pointer light on every `data-lg-track`
 * control, refraction registry, theme wave). Mount once in a layout. Components that need the engine also
 * install it themselves (reference-counted), so this is only needed where no glass component is present but
 * server-rendered Buttons should still catch the light.
 */
import { useGlassEngine } from './hooks';

export function GlassRoot() {
  useGlassEngine();
  return null;
}
