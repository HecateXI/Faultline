'use client';
import { useRef, useState } from 'react';
import { FaultField, StaticField, type FaultFieldHandle, type FieldMode, type TierName } from '@/components/fault-field';
import { Button } from '@/components/ui/button';

/** Engine state lab: drive every state of the Fault Field by hand (development and QA only). */
export function FieldLab({ still, tier }: { still?: React.ReactNode; tier?: TierName }) {
  const ref = useRef<FaultFieldHandle>(null);
  const [mode, setMode] = useState<FieldMode>('still');
  const [progress, setProgress] = useState<number | null>(null);
  const [stats, setStats] = useState('');
  const [mounted, setMounted] = useState(true);
  const sev = ['critical', 'high', 'medium', 'low'] as const;
  return (
    <div className="mx-auto grid max-w-page gap-8 px-gutter py-10 lg:grid-cols-12">
      <div className="lg:col-span-8">
        {mounted ? <FaultField ref={ref} fallback={still ?? <StaticField />} debug eager tier={tier} adaptive={!tier} onModeChange={setMode} /> : <div className="aspect-[16/10] w-full" />}
      </div>
      <div className="flex flex-col gap-3 lg:col-span-4">
        <p className="diag">mode: {mode}</p>
        <div className="flex flex-wrap gap-2">
          {(['idle', 'inspect'] as const).map((s) => <Button key={s} variant="secondary" size="lg" onClick={() => ref.current?.setState(s)}>{s}</Button>)}
          <Button variant="secondary" size="lg" onClick={() => { ref.current?.beginScan(); setProgress(null); }}>beginScan</Button>
          <Button variant="secondary" size="lg" onClick={() => ref.current?.resolve()}>resolve</Button>
          <Button variant="secondary" size="lg" onClick={() => ref.current?.reset()}>reset</Button>
          <Button variant="secondary" size="lg" onClick={() => ref.current?.pulseFracture()}>pulse</Button>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="lg" onClick={() => { const p = Math.min(1, (progress ?? 0) + 0.2); setProgress(p); ref.current?.setScanProgress(p); }}>progress +0.2</Button>
          <Button variant="secondary" size="lg" onClick={() => { setProgress(null); ref.current?.setScanProgress(null); }}>indeterminate</Button>
          <span className="diag self-center">progress: {progress === null ? 'null' : progress.toFixed(1)}</span>
        </div>
        <div className="flex flex-wrap gap-2">
          {sev.map((s) => <Button key={s} variant="secondary" size="lg" onClick={() => ref.current?.addFinding(s)}>finding: {s}</Button>)}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" size="lg" onClick={() => setStats(JSON.stringify(ref.current?.stats(), null, 1))}>stats</Button>
          <Button variant="ghost" size="lg" data-lab="mount" onClick={() => { setMounted((m) => !m); setMode('still'); }}>{mounted ? 'unmount' : 'mount'}</Button>
        </div>
        <pre className="diag whitespace-pre-wrap">{stats}</pre>
      </div>
    </div>
  );
}
