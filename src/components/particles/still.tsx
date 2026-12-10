'use client';
/**
 * The particle field's static fallback (stage static: no WebGL2, ?quality=static, governor gave up; or no
 * renderable float textures): the Nullora symbol as a few thousand soft points drawn once on a 2D canvas, in the
 * current section palette. Redrawn on theme change and resize only. Never animates.
 */
import { useEffect, useRef } from 'react';
import { sampleSymbol } from '@/components/brand/symbol-geometry';

export function ParticleStill({ className, count = 2600 }: { className?: string; count?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const s = sampleSymbol(count, { seed: 20261210, edgeBias: 0.32 });
    const draw = () => {
      const box = canvas.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.max(1, Math.round(box.width * dpr));
      canvas.height = Math.max(1, Math.round(box.height * dpr));
      const g = canvas.getContext('2d');
      if (!g) return;
      const cs = getComputedStyle(canvas);
      const light = document.documentElement.dataset.theme === 'light';
      const a = cs.getPropertyValue('--aurora-a').trim() || '#2fe3d0';
      const b = cs.getPropertyValue('--aurora-b').trim() || '#2ee59a';
      const c = cs.getPropertyValue('--aurora-c').trim() || '#7b6cff';
      const d = cs.getPropertyValue('--aurora-d').trim() || '#a5f3ff';
      g.clearRect(0, 0, canvas.width, canvas.height);
      g.globalCompositeOperation = light ? 'source-over' : 'lighter';
      const R = Math.min(canvas.width, canvas.height) * 0.4;
      const cx = canvas.width / 2, cy = canvas.height / 2;
      for (let i = 0; i < s.count; i++) {
        const x = cx + s.positions[i * 3] * R, y = cy - s.positions[i * 3 + 1] * R;
        const ribbon = s.part[i] === 1;
        const t = s.along[i];
        g.fillStyle = ribbon ? (t < 0.33 ? b : t < 0.66 ? a : c) : d;
        const k = (i * 0.618034) % 1;
        g.globalAlpha = (light ? 0.5 : 0.55) * (0.35 + 0.65 * k * k);
        const r = (k > 0.94 ? 1.9 : 0.9) * dpr;
        g.beginPath();
        g.arc(x, y, r, 0, Math.PI * 2);
        g.fill();
      }
    };
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(canvas);
    const mo = new MutationObserver(draw);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => { ro.disconnect(); mo.disconnect(); };
  }, [count]);
  return <canvas ref={ref} className={className ?? 'absolute inset-0 h-full w-full'} aria-hidden="true" />;
}
