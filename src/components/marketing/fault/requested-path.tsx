'use client';

import { usePathname } from 'next/navigation';
import s from './fault.module.css';

/** The address that was asked for, shown as plain text (React escapes it; it is never parsed as HTML). */
export function RequestedPath({ prefix = 'Requested' }: { prefix?: string }) {
  const path = usePathname();
  if (!path) return null;
  return <code className={s.path} title={path}>{prefix}: {path}</code>;
}
