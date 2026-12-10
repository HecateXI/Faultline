'use client';
/** SubNav for layouts (which cannot read the path on the server): the active tab follows the current path. */
import { usePathname } from 'next/navigation';
import { SubNav } from './subnav';

export function PathSubNav({ items, label }: { items: Array<{ href: string; label: string; exact?: boolean }>; label: string }) {
  const path = usePathname();
  return <SubNav label={label} items={items.map((i) => ({ href: i.href, label: i.label, active: i.exact ? path === i.href : path === i.href || path.startsWith(`${i.href}/`) }))} />;
}
